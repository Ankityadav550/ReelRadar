import csv
import io
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urlparse

import httpx
from apscheduler.schedulers.background import BackgroundScheduler
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from database import (
    add_account,
    delete_account,
    delete_orphan_reels_from_db,
    get_account,
    get_account_collection_status_data,
    get_account_usernames_set,
    get_accounts_with_stats,
    get_analytics_details,
    get_analytics_overview,
    get_collection_jobs,
    get_monitoring_status_data,
    get_orphan_reels,
    get_reel_by_shortcode,
    get_reels,
    get_reels_by_shortcodes,
    init_db,
    search_reels,
    set_monitoring_meta,
    update_account_status,
)
from google_sheets import (
    GoogleSheetsConfigError,
    GoogleSheetsPermissionError,
    GoogleSheetsQuotaError,
    GoogleSheetsSyncError,
    delete_account_reels_from_google_sheets,
    delete_orphan_rows_from_google_sheets,
    export_filtered_reels,
    export_selected_reels,
    get_google_sheets_status,
    inspect_google_sheets_orphans,
    sync_reels_to_google_sheets,
)
from job_manager import SchedulerSingletonLock, job_manager

load_dotenv()

init_db()

_embedded_scheduler_lock = SchedulerSingletonLock()
_embedded_scheduler: Optional[BackgroundScheduler] = None


def _embedded_scheduled_tick():
    job_manager.enqueue_all_active(trigger_type="scheduler", max_videos=15)
    if _embedded_scheduler:
        job = _embedded_scheduler.get_job("instagram_monitor")
        if job and job.next_run_time:
            set_monitoring_meta(
                "next_scheduled_collection_at",
                job.next_run_time.isoformat(),
            )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _embedded_scheduler
    init_db()
    job_manager.start_worker()

    if _embedded_scheduler_lock.acquire():
        sched = BackgroundScheduler()
        first_run = datetime.now().astimezone() + timedelta(minutes=30)
        sched.add_job(
            _embedded_scheduled_tick,
            trigger="interval",
            minutes=30,
            next_run_time=first_run,
            id="instagram_monitor",
            max_instances=1,
            coalesce=True,
        )
        sched.start()
        _embedded_scheduler = sched
        set_monitoring_meta("next_scheduled_collection_at", first_run.isoformat())

    try:
        yield
    finally:
        if _embedded_scheduler is not None:
            try:
                _embedded_scheduler.shutdown(wait=False)
            except Exception:
                pass
            _embedded_scheduler = None
            set_monitoring_meta("next_scheduled_collection_at", None)
        _embedded_scheduler_lock.release()
        job_manager.stop_worker()


app = FastAPI(
    title="ReelRadar — Instagram Monitoring API",
    version="1.2.0",
    lifespan=lifespan,
)

default_origins = [
    "https://reelradar-714j.onrender.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
env_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys([*default_origins, *env_origins])),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def _parse_accounts_param(accounts: Optional[List[str]]) -> Optional[List[str]]:
    if not accounts:
        return None
    parsed: List[str] = []
    for item in accounts:
        for part in item.split(","):
            cleaned = part.strip().lstrip("@").lower()
            if cleaned:
                parsed.append(cleaned)
    return parsed or None


class Account(BaseModel):
    username: str


class AccountStatusUpdate(BaseModel):
    active: bool


class GoogleSheetsSelectedRequest(BaseModel):
    shortcodes: List[str] = Field(..., min_length=1, max_length=500)


class GoogleSheetsFilteredRequest(BaseModel):
    accounts: Optional[List[str]] = None
    date_preset: Optional[str] = "all"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    min_likes: Optional[int] = Field(default=None, ge=0)
    max_likes: Optional[int] = Field(default=None, ge=0)
    min_comments: Optional[int] = Field(default=None, ge=0)
    max_comments: Optional[int] = Field(default=None, ge=0)
    min_views: Optional[int] = Field(default=None, ge=0)
    max_views: Optional[int] = Field(default=None, ge=0)
    q: Optional[str] = None
    has_video: bool = False
    has_views: bool = False
    sort_by: str = "newest"


@app.get("/")
def home():
    return {
        "status": "success",
        "message": "Instagram Monitoring API is running",
    }


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.post("/accounts/add")
def create_account(account: Account):
    try:
        result = add_account(account.username)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))

    if result["status"] == "exists":
        raise HTTPException(status_code=409, detail="Account already exists")

    enqueue_res = job_manager.enqueue_account(
        result["username"],
        trigger_type="auto_add",
        max_videos=15,
    )
    return {
        **result,
        "collection_queued": enqueue_res["queued"],
        "job": enqueue_res["job"],
        "message": "Account added successfully. Automatic collection has been queued.",
    }


@app.get("/accounts")
def list_accounts():
    return get_accounts_with_stats()


@app.get("/accounts/{username}/collection-status")
def account_collection_status(username: str):
    data = get_account_collection_status_data(username)
    if not data:
        raise HTTPException(status_code=404, detail="Account not found")
    return data


@app.patch("/accounts/{username}")
def patch_account(username: str, payload: AccountStatusUpdate):
    updated = update_account_status(username, payload.active)
    if not updated:
        raise HTTPException(status_code=404, detail="Account not found")
    return updated


@app.delete("/accounts/{username}")
async def remove_account(username: str, delete_reels: bool = Query(default=True)):
    account = get_account(username)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    clean_username = account["username"]

    sheet_res = {
        "configured": False,
        "deleted_rows": 0,
        "deleted_shortcodes": [],
        "message": "Skipped Google Sheets deletion (delete_reels=false).",
    }
    if delete_reels:
        try:
            sheet_res = await run_in_threadpool(
                delete_account_reels_from_google_sheets, clean_username
            )
        except Exception as err:
            _handle_sheets_error(err)

    job_manager.cancel_queued_for_account(clean_username)
    db_res = delete_account(clean_username, delete_reels=delete_reels)
    if not db_res["deleted"]:
        raise HTTPException(status_code=404, detail="Account not found")

    return {
        "status": "deleted",
        "deleted": True,
        "username": clean_username,
        "deleted_reels": db_res["deleted_reels"],
        "deleted_jobs": db_res["deleted_jobs"],
        "deleted_sheet_rows": sheet_res["deleted_rows"],
        "deleted_sheet_shortcodes": sheet_res["deleted_shortcodes"],
        "sheets_configured": sheet_res["configured"],
        "message": (
            f"Deleted @{clean_username}: removed {db_res['deleted_reels']} Reel(s) from SQLite"
            + (
                f" and {sheet_res['deleted_rows']} row(s) from Google Sheets."
                if sheet_res["configured"]
                else "."
            )
        ),
    }


@app.get("/maintenance/orphans")
async def inspect_orphans():
    sqlite_orphans = get_orphan_reels()
    valid_usernames = get_account_usernames_set()
    sheets_info = await run_in_threadpool(
        inspect_google_sheets_orphans, valid_usernames
    )
    return {
        "sqlite_orphan_count": len(sqlite_orphans),
        "sqlite_orphans": sqlite_orphans,
        "google_sheets": sheets_info,
    }


@app.post("/maintenance/orphans/cleanup")
async def cleanup_orphans():
    valid_usernames = get_account_usernames_set()
    try:
        sheet_res = await run_in_threadpool(
            delete_orphan_rows_from_google_sheets, valid_usernames
        )
    except Exception as err:
        _handle_sheets_error(err)

    db_res = delete_orphan_reels_from_db()
    return {
        "status": "cleaned",
        "sqlite_deleted_reels": db_res["deleted_reels"],
        "sqlite_deleted_shortcodes": db_res["deleted_shortcodes"],
        "sqlite_orphan_usernames": db_res["orphan_usernames"],
        "sheets_deleted_rows": sheet_res["deleted_rows"],
        "sheets_deleted_shortcodes": sheet_res["deleted_shortcodes"],
        "sheets_configured": sheet_res["configured"],
        "message": (
            f"Removed {db_res['deleted_reels']} orphan Reel(s) from SQLite"
            + (
                f" and {sheet_res['deleted_rows']} orphan row(s) from Google Sheets."
                if sheet_res["configured"]
                else "."
            )
        ),
    }


@app.post("/accounts/{username}/collect")
def trigger_account_collection(
    username: str,
    limit: int = Query(default=15, ge=1, le=50),
):
    account = get_account(username)
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")

    clean_username = account["username"]
    enqueue_res = job_manager.enqueue_account(
        clean_username,
        trigger_type="manual",
        max_videos=limit,
    )
    accounts_list = get_accounts_with_stats()
    updated_account = next(
        (a for a in accounts_list if a["username"].lower() == clean_username.lower()),
        None,
    )
    return {
        **enqueue_res,
        "account": updated_account,
    }


@app.post("/accounts/collect-all")
@app.post("/collect")
def trigger_collect_all(
    limit: int = Query(default=15, ge=1, le=50),
):
    return job_manager.enqueue_all_active(
        trigger_type="collect_all",
        max_videos=limit,
    )


@app.get("/collection/jobs")
def list_collection_jobs(
    username: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
):
    return get_collection_jobs(username=username, status=status, limit=limit)


@app.get("/collection/status")
@app.get("/monitoring/status")
def monitoring_status():
    data = get_monitoring_status_data()
    return {
        "api_status": "healthy",
        "worker_running": job_manager.is_worker_running,
        "scheduler_active": _embedded_scheduler is not None,
        "scheduler_interval_minutes": 30,
        **data,
    }


@app.get("/reels")
def list_reels():
    return get_reels()


@app.get("/reels/search")
def query_reels(
    accounts: Optional[List[str]] = Query(default=None),
    date_preset: Optional[str] = Query(default="all"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    min_likes: Optional[int] = Query(default=None, ge=0),
    max_likes: Optional[int] = Query(default=None, ge=0),
    min_comments: Optional[int] = Query(default=None, ge=0),
    max_comments: Optional[int] = Query(default=None, ge=0),
    min_views: Optional[int] = Query(default=None, ge=0),
    max_views: Optional[int] = Query(default=None, ge=0),
    q: Optional[str] = Query(default=None),
    has_video: bool = Query(default=False),
    has_views: bool = Query(default=False),
    sort_by: str = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=200),
):
    try:
        return search_reels(
            accounts=_parse_accounts_param(accounts),
            date_preset=date_preset,
            start_date=start_date,
            end_date=end_date,
            min_likes=min_likes,
            max_likes=max_likes,
            min_comments=min_comments,
            max_comments=max_comments,
            min_views=min_views,
            max_views=max_views,
            q=q,
            has_video=has_video,
            has_views=has_views,
            sort_by=sort_by,
            page=page,
            page_size=page_size,
            paginate=True,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@app.get("/reels/export/csv")
def export_reels_csv(
    shortcodes: Optional[List[str]] = Query(default=None),
    accounts: Optional[List[str]] = Query(default=None),
    date_preset: Optional[str] = Query(default="all"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    min_likes: Optional[int] = Query(default=None, ge=0),
    max_likes: Optional[int] = Query(default=None, ge=0),
    min_comments: Optional[int] = Query(default=None, ge=0),
    max_comments: Optional[int] = Query(default=None, ge=0),
    min_views: Optional[int] = Query(default=None, ge=0),
    max_views: Optional[int] = Query(default=None, ge=0),
    q: Optional[str] = Query(default=None),
    has_video: bool = Query(default=False),
    has_views: bool = Query(default=False),
    sort_by: str = Query(default="newest"),
):
    parsed_shortcodes = _parse_accounts_param(shortcodes)
    if parsed_shortcodes:
        # Preserve original case for shortcodes
        raw_codes: List[str] = []
        for item in shortcodes or []:
            for part in item.split(","):
                c = part.strip()
                if c:
                    raw_codes.append(c)
        rows = get_reels_by_shortcodes(raw_codes)
    else:
        try:
            result = search_reels(
                accounts=_parse_accounts_param(accounts),
                date_preset=date_preset,
                start_date=start_date,
                end_date=end_date,
                min_likes=min_likes,
                max_likes=max_likes,
                min_comments=min_comments,
                max_comments=max_comments,
                min_views=min_views,
                max_views=max_views,
                q=q,
                has_video=has_video,
                has_views=has_views,
                sort_by=sort_by,
                paginate=False,
            )
            rows = result["items"]
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))

    output = io.StringIO()
    output.write("\ufeff")
    fieldnames = [
        "username",
        "shortcode",
        "reel_url",
        "published_at",
        "likes",
        "comments",
        "views",
        "caption",
        "video_url",
        "thumbnail_url",
        "first_seen_at",
        "last_checked_at",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for row in rows:
        writer.writerow({key: row.get(key) for key in fieldnames})

    csv_bytes = output.getvalue().encode("utf-8")
    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="reelradar-export.csv"'
        },
    )


@app.get("/reels/{shortcode}")
def get_reel_detail(shortcode: str):
    reel = get_reel_by_shortcode(shortcode)
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")
    return reel


@app.get("/media/thumbnail/{shortcode}")
async def proxy_reel_thumbnail(shortcode: str):
    reel = get_reel_by_shortcode(shortcode)
    if not reel or not reel.get("thumbnail_url"):
        raise HTTPException(status_code=404, detail="Thumbnail not available")

    thumb_url = reel["thumbnail_url"]
    parsed = urlparse(thumb_url)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Invalid thumbnail URL")

    try:
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            resp = await client.get(
                thumb_url,
                headers={"User-Agent": "Mozilla/5.0"},
            )
        if resp.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail="Thumbnail URL expired or unavailable from Instagram CDN",
            )
        content_type = resp.headers.get("content-type", "image/jpeg")
        if not content_type.startswith("image/"):
            raise HTTPException(status_code=502, detail="Unexpected media content type")
        return Response(
            content=resp.content,
            media_type=content_type,
            headers={"Cache-Control": "public, max-age=1800"},
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Could not fetch thumbnail from Instagram CDN",
        )


@app.get("/analytics/overview")
def analytics_overview():
    return get_analytics_overview()


@app.get("/analytics/top-reels")
def analytics_top_reels(
    accounts: Optional[List[str]] = Query(default=None),
    date_preset: Optional[str] = Query(default="all"),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
):
    try:
        return get_analytics_details(
            accounts=_parse_accounts_param(accounts),
            date_preset=date_preset,
            start_date=start_date,
            end_date=end_date,
        )
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


# (monitoring/collection status defined above with /collection/status alias)


@app.get("/integrations/google-sheets/status")
async def google_sheets_status(check_connection: bool = Query(default=True)):
    return await run_in_threadpool(get_google_sheets_status, check_connection)


def _handle_sheets_error(err: Exception):
    if isinstance(err, GoogleSheetsConfigError):
        raise HTTPException(status_code=400, detail=str(err))
    if isinstance(err, GoogleSheetsPermissionError):
        raise HTTPException(status_code=403, detail=str(err))
    if isinstance(err, GoogleSheetsQuotaError):
        raise HTTPException(status_code=429, detail=str(err))
    if isinstance(err, ValueError):
        raise HTTPException(status_code=400, detail=str(err))
    if isinstance(err, GoogleSheetsSyncError):
        raise HTTPException(status_code=502, detail=str(err))
    raise HTTPException(status_code=500, detail=str(err))


@app.post("/integrations/google-sheets/sync")
async def google_sheets_sync_all():
    try:
        return await run_in_threadpool(sync_reels_to_google_sheets)
    except Exception as err:
        _handle_sheets_error(err)


@app.post("/integrations/google-sheets/export-filtered")
async def google_sheets_export_filtered(payload: GoogleSheetsFilteredRequest):
    filters = payload.model_dump()
    filters["accounts"] = _parse_accounts_param(payload.accounts)
    try:
        return await run_in_threadpool(export_filtered_reels, filters)
    except Exception as err:
        _handle_sheets_error(err)


@app.post("/integrations/google-sheets/export-selected")
async def google_sheets_export_selected(payload: GoogleSheetsSelectedRequest):
    clean_codes = list(
        dict.fromkeys(c.strip() for c in payload.shortcodes if c and c.strip())
    )
    if not clean_codes:
        raise HTTPException(
            status_code=400,
            detail="At least one Reel shortcode must be provided.",
        )
    reels = get_reels_by_shortcodes(clean_codes)
    if not reels:
        raise HTTPException(
            status_code=404,
            detail="None of the selected Reels were found in SQLite.",
        )
    try:
        return await run_in_threadpool(export_selected_reels, clean_codes)
    except Exception as err:
        _handle_sheets_error(err)
