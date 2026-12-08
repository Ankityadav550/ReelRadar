import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

import gspread
import pandas as pd
from dotenv import load_dotenv
from google.oauth2.service_account import Credentials
from gspread.exceptions import APIError, SpreadsheetNotFound, WorksheetNotFound
from gspread.utils import rowcol_to_a1

from database import (
    get_integration_logs,
    get_monitoring_meta_dict,
    get_reels,
    get_reels_by_shortcodes,
    log_integration_event,
    search_reels,
    set_monitoring_meta,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(BASE_DIR, ".env")

load_dotenv(ENV_PATH)

SCOPES = ["https://www.googleapis.com/auth/spreadsheets"]

SQLITE_REEL_COLUMNS = [
    "username",
    "shortcode",
    "reel_url",
    "caption",
    "published_at",
    "views",
    "likes",
    "comments",
    "video_url",
    "thumbnail_url",
    "first_seen_at",
    "last_checked_at",
]

VIDEO_LINK_COLUMN = "Video Link"
PUBLISHED_AT_IST_COLUMN = "published_at_ist"
IST_TIMEZONE = ZoneInfo("Asia/Kolkata")

REEL_COLUMNS = [
    "username",
    "shortcode",
    "reel_url",
    "caption",
    "published_at",
    PUBLISHED_AT_IST_COLUMN,
    "views",
    "likes",
    "comments",
    "video_url",
    VIDEO_LINK_COLUMN,
    "thumbnail_url",
    "first_seen_at",
    "last_checked_at",
]

INT_COLUMNS = {"views", "likes", "comments"}


class GoogleSheetsConfigError(Exception):
    """Raised when Google Sheets environment variables or credentials are missing/invalid."""


class GoogleSheetsPermissionError(Exception):
    """Raised when the service account lacks Editor permission on the spreadsheet."""


class GoogleSheetsQuotaError(Exception):
    """Raised when Google Sheets API quota/rate limits are exceeded."""


class GoogleSheetsSyncError(Exception):
    """Raised when communicating with Google Sheets fails."""


def _resolve_service_account_path(raw_path: str) -> str:
    cleaned = raw_path.strip().strip('"').strip("'")
    if not cleaned:
        return ""
    if os.path.isfile(cleaned):
        return os.path.abspath(cleaned)
    rel = os.path.join(BASE_DIR, cleaned)
    if os.path.isfile(rel):
        return os.path.abspath(rel)
    return cleaned


def _extract_spreadsheet_id(raw_value: str) -> str:
    cleaned = raw_value.strip().strip('"').strip("'")
    if not cleaned:
        return ""
    match = re.search(r"/spreadsheets/d/([a-zA-Z0-9-_]+)", cleaned)
    if match:
        return match.group(1)
    return cleaned


def _get_config() -> Dict[str, str]:
    if os.path.isfile(ENV_PATH):
        load_dotenv(ENV_PATH, override=True)
    else:
        load_dotenv(override=False)

    raw_sa = os.getenv("GOOGLE_SERVICE_ACCOUNT_FILE", "")
    raw_sheet_id = os.getenv("GOOGLE_SPREADSHEET_ID", "")
    raw_worksheet = os.getenv("GOOGLE_WORKSHEET_NAME", "Reels")

    return {
        "raw_service_account_file": raw_sa.strip(),
        "service_account_file": _resolve_service_account_path(raw_sa),
        "spreadsheet_id": _extract_spreadsheet_id(raw_sheet_id),
        "worksheet_name": raw_worksheet.strip() or "Reels",
    }


def _read_service_account_email(sa_file: str) -> Optional[str]:
    if not sa_file or not os.path.isfile(sa_file):
        return None
    try:
        with open(sa_file, "r", encoding="utf-8") as fp:
            data = json.load(fp)
    except json.JSONDecodeError as exc:
        raise GoogleSheetsConfigError(
            f"GOOGLE_SERVICE_ACCOUNT_FILE is not valid JSON: {exc}"
        ) from exc
    except OSError as exc:
        raise GoogleSheetsConfigError(
            f"Cannot read GOOGLE_SERVICE_ACCOUNT_FILE: {exc}"
        ) from exc

    if data.get("type") != "service_account":
        raise GoogleSheetsConfigError(
            "GOOGLE_SERVICE_ACCOUNT_FILE must be a Google Cloud Service Account JSON key (type='service_account')."
        )
    if not data.get("client_email") or not data.get("private_key"):
        raise GoogleSheetsConfigError(
            "GOOGLE_SERVICE_ACCOUNT_FILE is missing 'client_email' or 'private_key'."
        )
    return str(data["client_email"])


def _is_quota_error(exc: APIError) -> bool:
    status = getattr(getattr(exc, "response", None), "status_code", None)
    text = str(exc).lower()
    return status == 429 or "quota" in text or "rate limit" in text


def _is_permission_error(exc: Exception) -> bool:
    if isinstance(exc, PermissionError):
        return True
    if isinstance(exc, APIError):
        status = getattr(getattr(exc, "response", None), "status_code", None)
        text = str(exc).lower()
        return status == 403 or "permission" in text or "does not have permission" in text
    return False


def _with_quota_retry(fn, max_retries: int = 3):
    delay = 1.5
    for attempt in range(max_retries):
        try:
            return fn()
        except APIError as exc:
            if _is_quota_error(exc):
                if attempt == max_retries - 1:
                    raise GoogleSheetsQuotaError(
                        "Google Sheets API quota exceeded. Please wait a moment and try again."
                    ) from exc
                time.sleep(delay)
                delay *= 2
            else:
                raise


def connect_to_google_sheets() -> Tuple[gspread.Client, gspread.Spreadsheet]:
    """Authenticate via Google Cloud service account and open the configured spreadsheet."""
    cfg = _get_config()
    sa_file = cfg["service_account_file"]
    spreadsheet_id = cfg["spreadsheet_id"]

    if not cfg["raw_service_account_file"]:
        raise GoogleSheetsConfigError(
            "GOOGLE_SERVICE_ACCOUNT_FILE is not configured in backend .env."
        )
    if not os.path.isfile(sa_file):
        raise GoogleSheetsConfigError(
            f"Service account JSON file was not found on the backend ({cfg['raw_service_account_file']})."
        )
    if not spreadsheet_id:
        raise GoogleSheetsConfigError(
            "GOOGLE_SPREADSHEET_ID is not configured in backend .env."
        )

    sa_email = _read_service_account_email(sa_file)

    try:
        credentials = Credentials.from_service_account_file(sa_file, scopes=SCOPES)
        client = gspread.authorize(credentials)
        spreadsheet = _with_quota_retry(lambda: client.open_by_key(spreadsheet_id))
        return client, spreadsheet
    except (GoogleSheetsConfigError, GoogleSheetsQuotaError):
        raise
    except SpreadsheetNotFound as exc:
        raise GoogleSheetsSyncError(
            f"Google Spreadsheet '{spreadsheet_id}' was not found. "
            f"Verify GOOGLE_SPREADSHEET_ID and share the spreadsheet with {sa_email or 'your service account email'}."
        ) from exc
    except PermissionError as exc:
        raise GoogleSheetsPermissionError(
            f"Google Sheets permission denied (403). Share the spreadsheet with service account '{sa_email}' as Editor."
        ) from exc
    except APIError as exc:
        if _is_permission_error(exc):
            raise GoogleSheetsPermissionError(
                f"Google Sheets permission denied (403). Share the spreadsheet with service account '{sa_email}' as Editor, and ensure Google Sheets API is enabled."
            ) from exc
        raise GoogleSheetsSyncError(f"Google Sheets API error: {exc}") from exc
    except Exception as exc:
        raise GoogleSheetsConfigError(
            f"Could not authenticate with Google service account credentials: {exc}"
        ) from exc


def create_worksheet_if_missing(
    spreadsheet: gspread.Spreadsheet,
    worksheet_name: Optional[str] = None,
) -> gspread.Worksheet:
    """Return the target worksheet, creating it with standard headers if missing."""
    cfg = _get_config()
    target_name = (worksheet_name or cfg["worksheet_name"]).strip() or "Reels"

    try:
        worksheet = _with_quota_retry(lambda: spreadsheet.worksheet(target_name))
    except WorksheetNotFound:
        worksheet = _with_quota_retry(
            lambda: spreadsheet.add_worksheet(
                title=target_name,
                rows=1000,
                cols=max(len(REEL_COLUMNS), 13),
            )
        )
        _with_quota_retry(
            lambda: worksheet.update(
                range_name="A1",
                values=[REEL_COLUMNS],
                value_input_option="RAW",
            )
        )
        return worksheet

    existing_headers = _with_quota_retry(lambda: worksheet.row_values(1))
    if not existing_headers:
        _with_quota_retry(
            lambda: worksheet.update(
                range_name="A1",
                values=[REEL_COLUMNS],
                value_input_option="RAW",
            )
        )
        return worksheet

    # Clean up empty blank columns or an empty misplaced Video Link column before positioning
    if "video_url" in existing_headers:
        desired_link_idx = existing_headers.index("video_url") + 1
        cols_to_delete: List[int] = []
        for idx, h in enumerate(existing_headers):
            cleaned_h = h.strip()
            is_blank = cleaned_h == ""
            is_misplaced_link = (
                cleaned_h.lower() == VIDEO_LINK_COLUMN.lower()
                and idx != desired_link_idx
            )
            if is_blank or is_misplaced_link:
                col_vals = _with_quota_retry(lambda c=idx + 1: worksheet.col_values(c))
                if len(col_vals) <= 1:
                    cols_to_delete.append(idx)

        if cols_to_delete:
            requests = [
                {
                    "deleteDimension": {
                        "range": {
                            "sheetId": worksheet.id,
                            "dimension": "COLUMNS",
                            "startIndex": c_idx,
                            "endIndex": c_idx + 1,
                        }
                    }
                }
                for c_idx in sorted(cols_to_delete, reverse=True)
            ]
            _with_quota_retry(lambda: spreadsheet.batch_update({"requests": requests}))
            existing_headers = _with_quota_retry(lambda: worksheet.row_values(1))

    # Insert "Video Link" immediately after "video_url" without disturbing existing column data
    if VIDEO_LINK_COLUMN not in existing_headers and "video_url" in existing_headers:
        insert_idx = existing_headers.index("video_url") + 1
        _with_quota_retry(
            lambda: spreadsheet.batch_update(
                {
                    "requests": [
                        {
                            "insertDimension": {
                                "range": {
                                    "sheetId": worksheet.id,
                                    "dimension": "COLUMNS",
                                    "startIndex": insert_idx,
                                    "endIndex": insert_idx + 1,
                                },
                                "inheritFromBefore": True,
                            }
                        }
                    ]
                }
            )
        )
        header_a1 = rowcol_to_a1(1, insert_idx + 1)
        _with_quota_retry(
            lambda: worksheet.update(
                range_name=header_a1,
                values=[[VIDEO_LINK_COLUMN]],
                value_input_option="RAW",
            )
        )
        existing_headers = _with_quota_retry(lambda: worksheet.row_values(1))

    missing = [col for col in REEL_COLUMNS if col not in existing_headers]
    if missing:
        updated_headers = [*existing_headers, *missing]
        if worksheet.col_count < len(updated_headers):
            _with_quota_retry(lambda: worksheet.add_cols(len(updated_headers) - worksheet.col_count))
        _with_quota_retry(
            lambda: worksheet.update(
                range_name="A1",
                values=[updated_headers],
                value_input_option="RAW",
            )
        )

    return worksheet


def prepare_reels_dataframe(reels: List[Dict[str, Any]]) -> pd.DataFrame:
    """Normalize and deduplicate Reel rows using pandas."""
    if not reels:
        return pd.DataFrame(columns=SQLITE_REEL_COLUMNS)

    df = pd.DataFrame(reels)
    for col in SQLITE_REEL_COLUMNS:
        if col not in df.columns:
            df[col] = None

    df = df[SQLITE_REEL_COLUMNS].copy()
    df["shortcode"] = df["shortcode"].fillna("").astype(str).str.strip()
    df = df[df["shortcode"] != ""]
    df = df.drop_duplicates(subset=["shortcode"], keep="last")
    return df


def _format_cell_value(col: str, val: Any) -> Any:
    if val is None or pd.isna(val):
        return ""
    if col in INT_COLUMNS:
        try:
            return int(val)
        except (TypeError, ValueError):
            return ""
    text = str(val)
    if text.startswith(("=", "+", "-")):
        return f"'{text}"
    return text


def _format_published_at_ist(value: Any) -> str:
    if value is None or pd.isna(value):
        return ""
    raw_value = str(value).strip()
    if not raw_value:
        return ""

    normalized = (
        raw_value.replace(" ", "T", 1)
        if " " in raw_value and "T" not in raw_value
        else raw_value
    )
    if normalized.endswith(("Z", "z")):
        normalized = normalized[:-1] + "+00:00"
    published_at = datetime.fromisoformat(normalized)
    if published_at.tzinfo is None:
        published_at = published_at.replace(tzinfo=timezone.utc)
    return published_at.astimezone(IST_TIMEZONE).strftime("%Y-%m-%d %I:%M %p IST")


def _build_video_link_formula(
    row_number: int,
    record: Dict[str, Any],
    headers: List[str],
) -> str:
    """Build a dynamic =HYPERLINK(cell,\"Open Video\") formula referencing the row's video_url cell."""
    video_url = record.get("video_url")
    if video_url is None or pd.isna(video_url) or not str(video_url).strip():
        return ""
    if "video_url" not in headers:
        return ""
    video_col_1based = headers.index("video_url") + 1
    video_cell_a1 = rowcol_to_a1(row_number, video_col_1based)
    return f'=HYPERLINK({video_cell_a1},"Open Video")'


def repair_video_link_formulas(
    worksheet: gspread.Worksheet,
) -> int:
    """Repair any existing rows whose Video Link cell is empty, plain text, or mis-formatted."""
    headers = _with_quota_retry(lambda: worksheet.row_values(1))
    if "video_url" not in headers or VIDEO_LINK_COLUMN not in headers:
        return 0

    video_url_idx = headers.index("video_url")
    video_link_idx = headers.index(VIDEO_LINK_COLUMN)
    all_formulas = _with_quota_retry(
        lambda: worksheet.get_all_values(value_render_option="FORMULA")
    )
    if len(all_formulas) <= 1:
        return 0

    repair_updates: List[Dict[str, Any]] = []
    for row_num in range(2, len(all_formulas) + 1):
        row = all_formulas[row_num - 1]
        video_url_val = str(row[video_url_idx]).strip() if video_url_idx < len(row) else ""
        if not video_url_val:
            continue

        video_cell_a1 = rowcol_to_a1(row_num, video_url_idx + 1)
        expected_formula = f'=HYPERLINK({video_cell_a1},"Open Video")'
        current_link_val = (
            str(row[video_link_idx]).strip() if video_link_idx < len(row) else ""
        )

        if current_link_val != expected_formula:
            target_a1 = rowcol_to_a1(row_num, video_link_idx + 1)
            repair_updates.append(
                {
                    "range": target_a1,
                    "values": [[expected_formula]],
                }
            )

    if not repair_updates:
        return 0

    for i in range(0, len(repair_updates), 200):
        chunk = repair_updates[i : i + 200]
        _with_quota_retry(
            lambda c=chunk: worksheet.batch_update(c, value_input_option="USER_ENTERED")
        )
    return len(repair_updates)


def repair_existing_video_links() -> Dict[str, Any]:
    """Ensure Video Link column exists right after video_url and repair all existing rows."""
    cfg = _get_config()
    _, spreadsheet = connect_to_google_sheets()
    worksheet = create_worksheet_if_missing(spreadsheet, cfg["worksheet_name"])
    repaired_count = repair_video_link_formulas(worksheet)
    return {
        "status": "success",
        "spreadsheet_name": spreadsheet.title,
        "worksheet_name": worksheet.title,
        "repaired_rows": repaired_count,
        "message": f"Repaired {repaired_count} Video Link formula cell(s) in '{worksheet.title}'.",
    }


def _cell_value_for_sheet(
    col_name: str,
    row_number: int,
    record: Dict[str, Any],
    headers: List[str],
) -> Any:
    if col_name == VIDEO_LINK_COLUMN:
        return _build_video_link_formula(row_number, record, headers)
    if col_name == PUBLISHED_AT_IST_COLUMN:
        return _format_published_at_ist(record.get("published_at"))
    if col_name in SQLITE_REEL_COLUMNS:
        return _format_cell_value(col_name, record.get(col_name))
    return ""


def _record_to_header_aligned_updates(
    row_number: int,
    record: Dict[str, Any],
    headers: List[str],
) -> List[Dict[str, Any]]:
    """Build contiguous range update payloads only for Reel columns, leaving unrelated columns untouched."""
    col_indices = sorted(
        (idx, headers[idx])
        for idx in range(len(headers))
        if headers[idx] in REEL_COLUMNS
    )
    if not col_indices:
        return []

    ranges: List[Dict[str, Any]] = []
    group_start = col_indices[0][0]
    group_vals = [_cell_value_for_sheet(col_indices[0][1], row_number, record, headers)]
    prev_idx = group_start

    for idx, col_name in col_indices[1:]:
        val = _cell_value_for_sheet(col_name, row_number, record, headers)
        if idx == prev_idx + 1:
            group_vals.append(val)
        else:
            start_a1 = rowcol_to_a1(row_number, group_start + 1)
            end_a1 = rowcol_to_a1(row_number, prev_idx + 1)
            ranges.append(
                {
                    "range": f"{start_a1}:{end_a1}" if start_a1 != end_a1 else start_a1,
                    "values": [group_vals],
                }
            )
            group_start = idx
            group_vals = [val]
        prev_idx = idx

    start_a1 = rowcol_to_a1(row_number, group_start + 1)
    end_a1 = rowcol_to_a1(row_number, prev_idx + 1)
    ranges.append(
        {
            "range": f"{start_a1}:{end_a1}" if start_a1 != end_a1 else start_a1,
            "values": [group_vals],
        }
    )
    return ranges


def sync_reels_to_google_sheets(
    reels: Optional[List[Dict[str, Any]]] = None,
    sync_label: str = "full_sync",
) -> Dict[str, Any]:
    """Insert or update Reels in Google Sheets keyed by shortcode."""
    source_reels = get_reels() if reels is None else reels
    df = prepare_reels_dataframe(source_reels)

    cfg = _get_config()
    worksheet_name = cfg["worksheet_name"]

    if df.empty:
        return {
            "status": "success",
            "sync_type": sync_label,
            "spreadsheet_name": None,
            "worksheet_name": worksheet_name,
            "total_processed": 0,
            "inserted": 0,
            "updated": 0,
            "total_sheet_rows": 0,
            "synced_at": datetime.utcnow().isoformat(timespec="seconds"),
            "message": "No matching Reels found in SQLite to sync.",
        }

    try:
        _, spreadsheet = connect_to_google_sheets()
        worksheet = create_worksheet_if_missing(spreadsheet, worksheet_name)

        headers = _with_quota_retry(lambda: worksheet.row_values(1))
        if "shortcode" not in headers:
            raise GoogleSheetsSyncError(
                f"Worksheet '{worksheet.title}' is missing the required 'shortcode' header."
            )

        shortcode_col_num = headers.index("shortcode") + 1
        existing_shortcodes = _with_quota_retry(
            lambda: worksheet.col_values(shortcode_col_num)
        )

        shortcode_to_row: Dict[str, int] = {}
        for row_idx, code in enumerate(existing_shortcodes[1:], start=2):
            cleaned = str(code).strip()
            if cleaned:
                shortcode_to_row[cleaned] = row_idx

        existing_all_rows = _with_quota_retry(lambda: worksheet.get_all_values())
        next_insert_row = max(len(existing_all_rows), len(existing_shortcodes), 1) + 1

        batch_updates: List[Dict[str, Any]] = []
        new_rows: List[List[Any]] = []
        updated_count = 0

        records = df.to_dict(orient="records")
        for record in records:
            code = str(record["shortcode"]).strip()
            if code in shortcode_to_row:
                row_num = shortcode_to_row[code]
                batch_updates.extend(
                    _record_to_header_aligned_updates(row_num, record, headers)
                )
                updated_count += 1
            else:
                target_row = next_insert_row + len(new_rows)
                aligned_row = [
                    _cell_value_for_sheet(col, target_row, record, headers)
                    for col in headers
                ]
                new_rows.append(aligned_row)

        chunk_size = 150
        for i in range(0, len(batch_updates), chunk_size):
            chunk = batch_updates[i : i + chunk_size]
            _with_quota_retry(
                lambda c=chunk: worksheet.batch_update(
                    c, value_input_option="USER_ENTERED"
                )
            )

        inserted_count = len(new_rows)
        if inserted_count > 0:
            required_rows = next_insert_row + inserted_count - 1
            if worksheet.row_count < required_rows:
                _with_quota_retry(
                    lambda: worksheet.add_rows(required_rows - worksheet.row_count)
                )
            append_chunk_size = 300
            for i in range(0, inserted_count, append_chunk_size):
                chunk = new_rows[i : i + append_chunk_size]
                start_row = next_insert_row + i
                _with_quota_retry(
                    lambda c=chunk, sr=start_row: worksheet.update(
                        range_name=f"A{sr}",
                        values=c,
                        value_input_option="USER_ENTERED",
                    )
                )

        repaired_count = repair_video_link_formulas(worksheet)

        total_sheet_rows = max(0, len(existing_shortcodes) - 1) + inserted_count
        synced_at = datetime.utcnow().isoformat(timespec="seconds")
        total_processed = inserted_count + updated_count

        set_monitoring_meta("gsheets_last_sync_at", synced_at)
        set_monitoring_meta("gsheets_last_sync_count", str(total_processed))
        set_monitoring_meta("gsheets_spreadsheet_name", spreadsheet.title)
        set_monitoring_meta("gsheets_worksheet_name", worksheet.title)
        set_monitoring_meta("gsheets_total_sheet_rows", str(total_sheet_rows))

        msg = (
            f"Synced {total_processed} Reel(s) to '{spreadsheet.title}' / '{worksheet.title}' "
            f"({inserted_count} inserted, {updated_count} updated)."
        )
        log_integration_event(
            integration="google_sheets",
            status="success",
            shortcode=sync_label,
            http_status=200,
            message=msg,
        )

        return {
            "status": "success",
            "sync_type": sync_label,
            "spreadsheet_name": spreadsheet.title,
            "worksheet_name": worksheet.title,
            "total_processed": total_processed,
            "inserted": inserted_count,
            "updated": updated_count,
            "total_sheet_rows": total_sheet_rows,
            "synced_at": synced_at,
            "message": msg,
        }

    except (
        GoogleSheetsConfigError,
        GoogleSheetsPermissionError,
        GoogleSheetsQuotaError,
        GoogleSheetsSyncError,
    ) as exc:
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode=sync_label,
            message=str(exc),
        )
        raise
    except APIError as exc:
        if _is_permission_error(exc):
            sa_email = None
            try:
                sa_email = _read_service_account_email(cfg["service_account_file"])
            except Exception:
                pass
            err_msg = (
                f"Google Sheets permission denied (403). Ensure '{sa_email or 'service account'}' "
                "has Editor access to the spreadsheet."
            )
            log_integration_event(
                integration="google_sheets",
                status="error",
                shortcode=sync_label,
                http_status=403,
                message=err_msg,
            )
            raise GoogleSheetsPermissionError(err_msg) from exc

        err_msg = (
            "Google Sheets API quota exceeded."
            if _is_quota_error(exc)
            else f"Google Sheets API error: {exc}"
        )
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode=sync_label,
            message=err_msg,
        )
        if _is_quota_error(exc):
            raise GoogleSheetsQuotaError(err_msg) from exc
        raise GoogleSheetsSyncError(err_msg) from exc
    except Exception as exc:
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode=sync_label,
            message=str(exc),
        )
        raise GoogleSheetsSyncError(f"Failed to sync to Google Sheets: {exc}") from exc


def export_filtered_reels(filters: Dict[str, Any]) -> Dict[str, Any]:
    """Query SQLite with search filters and sync matching Reels to Google Sheets."""
    result = search_reels(
        accounts=filters.get("accounts"),
        date_preset=filters.get("date_preset"),
        start_date=filters.get("start_date"),
        end_date=filters.get("end_date"),
        min_likes=filters.get("min_likes"),
        max_likes=filters.get("max_likes"),
        min_comments=filters.get("min_comments"),
        max_comments=filters.get("max_comments"),
        min_views=filters.get("min_views"),
        max_views=filters.get("max_views"),
        q=filters.get("q"),
        has_video=bool(filters.get("has_video", False)),
        has_views=bool(filters.get("has_views", False)),
        sort_by=filters.get("sort_by") or "newest",
        paginate=False,
    )
    items = result["items"]
    return sync_reels_to_google_sheets(reels=items, sync_label="filtered_export")


def export_selected_reels(shortcodes: List[str]) -> Dict[str, Any]:
    """Fetch selected Reels by shortcode from SQLite and sync them to Google Sheets."""
    clean_codes = [c.strip() for c in shortcodes if c and c.strip()]
    if not clean_codes:
        raise ValueError("At least one Reel shortcode must be selected.")
    items = get_reels_by_shortcodes(clean_codes)
    return sync_reels_to_google_sheets(reels=items, sync_label="selected_export")


def is_google_sheets_configured() -> bool:
    cfg = _get_config()
    sa_file = cfg["service_account_file"]
    return bool(
        cfg["raw_service_account_file"]
        and sa_file
        and os.path.isfile(sa_file)
        and cfg["spreadsheet_id"]
    )


def _delete_worksheet_rows_batch(
    spreadsheet: gspread.Spreadsheet,
    worksheet: gspread.Worksheet,
    row_numbers_1based: List[int],
):
    """Delete specific 1-based data rows (>1) using descending contiguous deleteDimension ranges."""
    valid_rows = sorted({r for r in row_numbers_1based if r >= 2}, reverse=True)
    if not valid_rows:
        return

    ranges: List[Tuple[int, int]] = []
    block_end = valid_rows[0]
    block_start = valid_rows[0]

    for r in valid_rows[1:]:
        if r == block_start - 1:
            block_start = r
        else:
            ranges.append((block_start, block_end))
            block_start = r
            block_end = r
    ranges.append((block_start, block_end))

    requests = [
        {
            "deleteDimension": {
                "range": {
                    "sheetId": worksheet.id,
                    "dimension": "ROWS",
                    "startIndex": start_row - 1,
                    "endIndex": end_row,
                }
            }
        }
        for start_row, end_row in ranges
    ]

    _with_quota_retry(lambda: spreadsheet.batch_update({"requests": requests}))


def _read_sheet_username_and_shortcode_rows(
    worksheet: gspread.Worksheet,
) -> Tuple[List[str], List[Tuple[int, str, str]]]:
    headers = _with_quota_retry(lambda: worksheet.row_values(1))
    if not headers or "username" not in headers:
        return headers, []

    user_col = headers.index("username") + 1
    usernames = _with_quota_retry(lambda: worksheet.col_values(user_col))

    shortcodes: List[str] = []
    if "shortcode" in headers:
        sc_col = headers.index("shortcode") + 1
        shortcodes = _with_quota_retry(lambda: worksheet.col_values(sc_col))

    rows: List[Tuple[int, str, str]] = []
    for idx in range(1, len(usernames)):
        uname = str(usernames[idx]).strip().lstrip("@").lower()
        sc = str(shortcodes[idx]).strip() if idx < len(shortcodes) else ""
        if uname or sc:
            rows.append((idx + 1, uname, sc))
    return headers, rows


def delete_account_reels_from_google_sheets(username: str) -> Dict[str, Any]:
    """Delete all Google Sheets rows belonging to username while preserving all other accounts."""
    clean_username = username.strip().lstrip("@").lower()
    cfg = _get_config()
    worksheet_name = cfg["worksheet_name"]

    if not is_google_sheets_configured():
        return {
            "configured": False,
            "deleted_rows": 0,
            "deleted_shortcodes": [],
            "spreadsheet_name": None,
            "worksheet_name": worksheet_name,
            "message": "Google Sheets is not configured; skipped spreadsheet row cleanup.",
        }

    try:
        _, spreadsheet = connect_to_google_sheets()
        try:
            worksheet = _with_quota_retry(lambda: spreadsheet.worksheet(worksheet_name))
        except WorksheetNotFound:
            return {
                "configured": True,
                "deleted_rows": 0,
                "deleted_shortcodes": [],
                "spreadsheet_name": spreadsheet.title,
                "worksheet_name": worksheet_name,
                "message": f"Worksheet '{worksheet_name}' does not exist; no rows deleted.",
            }

        _, rows = _read_sheet_username_and_shortcode_rows(worksheet)
        matching = [
            (row_num, sc)
            for row_num, uname, sc in rows
            if uname == clean_username
        ]

        if not matching:
            return {
                "configured": True,
                "deleted_rows": 0,
                "deleted_shortcodes": [],
                "spreadsheet_name": spreadsheet.title,
                "worksheet_name": worksheet.title,
                "message": f"No Google Sheets rows found for @{clean_username}.",
            }

        row_nums = [r for r, _ in matching]
        deleted_codes = [sc for _, sc in matching if sc]
        _delete_worksheet_rows_batch(spreadsheet, worksheet, row_nums)

        remaining_rows = max(0, len(rows) - len(matching))
        set_monitoring_meta("gsheets_total_sheet_rows", str(remaining_rows))

        msg = (
            f"Deleted {len(matching)} row(s) for @{clean_username} "
            f"from '{spreadsheet.title}' / '{worksheet.title}'."
        )
        log_integration_event(
            integration="google_sheets",
            status="success",
            shortcode="delete_account",
            username=clean_username,
            http_status=200,
            message=msg,
        )

        return {
            "configured": True,
            "deleted_rows": len(matching),
            "deleted_shortcodes": deleted_codes,
            "spreadsheet_name": spreadsheet.title,
            "worksheet_name": worksheet.title,
            "total_sheet_rows": remaining_rows,
            "message": msg,
        }
    except (
        GoogleSheetsConfigError,
        GoogleSheetsPermissionError,
        GoogleSheetsQuotaError,
        GoogleSheetsSyncError,
    ) as exc:
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode="delete_account",
            username=clean_username,
            message=str(exc),
        )
        raise
    except APIError as exc:
        err_msg = (
            "Google Sheets API quota exceeded."
            if _is_quota_error(exc)
            else f"Google Sheets API error: {exc}"
        )
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode="delete_account",
            username=clean_username,
            message=err_msg,
        )
        if _is_quota_error(exc):
            raise GoogleSheetsQuotaError(err_msg) from exc
        raise GoogleSheetsSyncError(err_msg) from exc
    except Exception as exc:
        log_integration_event(
            integration="google_sheets",
            status="error",
            shortcode="delete_account",
            username=clean_username,
            message=str(exc),
        )
        raise GoogleSheetsSyncError(
            f"Failed to delete @{clean_username} rows from Google Sheets: {exc}"
        ) from exc


def inspect_google_sheets_orphans(valid_usernames: set) -> Dict[str, Any]:
    """Read-only check for Google Sheets rows whose username is not in SQLite accounts."""
    cfg = _get_config()
    worksheet_name = cfg["worksheet_name"]

    if not is_google_sheets_configured():
        return {
            "configured": False,
            "connected": False,
            "worksheet_name": worksheet_name,
            "orphan_rows": [],
            "error": None,
        }

    try:
        _, spreadsheet = connect_to_google_sheets()
        try:
            worksheet = _with_quota_retry(lambda: spreadsheet.worksheet(worksheet_name))
        except WorksheetNotFound:
            return {
                "configured": True,
                "connected": True,
                "spreadsheet_name": spreadsheet.title,
                "worksheet_name": worksheet_name,
                "orphan_rows": [],
                "error": None,
            }

        _, rows = _read_sheet_username_and_shortcode_rows(worksheet)
        orphans = [
            {"row_number": row_num, "username": uname, "shortcode": sc}
            for row_num, uname, sc in rows
            if uname and uname not in valid_usernames
        ]
        return {
            "configured": True,
            "connected": True,
            "spreadsheet_name": spreadsheet.title,
            "worksheet_name": worksheet.title,
            "total_sheet_rows": len(rows),
            "orphan_rows": orphans,
            "error": None,
        }
    except Exception as exc:
        return {
            "configured": True,
            "connected": False,
            "worksheet_name": worksheet_name,
            "orphan_rows": [],
            "error": str(exc),
        }


def delete_orphan_rows_from_google_sheets(valid_usernames: set) -> Dict[str, Any]:
    """Delete only Google Sheets rows whose username does not exist in SQLite accounts."""
    cfg = _get_config()
    worksheet_name = cfg["worksheet_name"]

    if not is_google_sheets_configured():
        return {
            "configured": False,
            "deleted_rows": 0,
            "deleted_shortcodes": [],
            "orphan_usernames": [],
            "message": "Google Sheets is not configured; skipped sheet orphan cleanup.",
        }

    _, spreadsheet = connect_to_google_sheets()
    try:
        worksheet = _with_quota_retry(lambda: spreadsheet.worksheet(worksheet_name))
    except WorksheetNotFound:
        return {
            "configured": True,
            "deleted_rows": 0,
            "deleted_shortcodes": [],
            "orphan_usernames": [],
            "message": f"Worksheet '{worksheet_name}' does not exist.",
        }

    _, rows = _read_sheet_username_and_shortcode_rows(worksheet)
    orphans = [
        (row_num, uname, sc)
        for row_num, uname, sc in rows
        if uname and uname not in valid_usernames
    ]

    if not orphans:
        return {
            "configured": True,
            "deleted_rows": 0,
            "deleted_shortcodes": [],
            "orphan_usernames": [],
            "spreadsheet_name": spreadsheet.title,
            "worksheet_name": worksheet.title,
            "message": "No orphan rows found in Google Sheets.",
        }

    row_nums = [r for r, _, _ in orphans]
    deleted_codes = [sc for _, _, sc in orphans if sc]
    orphan_users = sorted({u for _, u, _ in orphans})

    _delete_worksheet_rows_batch(spreadsheet, worksheet, row_nums)
    remaining_rows = max(0, len(rows) - len(orphans))
    set_monitoring_meta("gsheets_total_sheet_rows", str(remaining_rows))

    msg = (
        f"Deleted {len(orphans)} orphan row(s) from '{spreadsheet.title}' / '{worksheet.title}'."
    )
    log_integration_event(
        integration="google_sheets",
        status="success",
        shortcode="orphan_cleanup",
        http_status=200,
        message=msg,
    )

    return {
        "configured": True,
        "deleted_rows": len(orphans),
        "deleted_shortcodes": deleted_codes,
        "orphan_usernames": orphan_users,
        "spreadsheet_name": spreadsheet.title,
        "worksheet_name": worksheet.title,
        "total_sheet_rows": remaining_rows,
        "message": msg,
    }


def get_google_sheets_status(check_live: bool = True) -> Dict[str, Any]:
    """Return backend-safe Google Sheets configuration, connection status, and sync history."""
    cfg = _get_config()
    sa_file = cfg["service_account_file"]
    spreadsheet_id = cfg["spreadsheet_id"]
    worksheet_name = cfg["worksheet_name"]

    has_sa = bool(cfg["raw_service_account_file"])
    sa_exists = bool(sa_file and os.path.isfile(sa_file))
    has_sheet_id = bool(spreadsheet_id)
    configured = has_sa and sa_exists and has_sheet_id

    sa_email: Optional[str] = None
    json_error: Optional[str] = None
    if sa_exists:
        try:
            sa_email = _read_service_account_email(sa_file)
        except GoogleSheetsConfigError as exc:
            json_error = str(exc)
            configured = False

    meta = get_monitoring_meta_dict()
    recent_logs = get_integration_logs(limit=25, integration="google_sheets")

    connected = False
    spreadsheet_name = meta.get("gsheets_spreadsheet_name")
    worksheet_exists: Optional[bool] = None
    sheet_record_count: Optional[int] = (
        int(meta["gsheets_total_sheet_rows"])
        if meta.get("gsheets_total_sheet_rows") is not None
        and meta.get("gsheets_total_sheet_rows", "").isdigit()
        else None
    )
    error: Optional[str] = json_error

    if not configured and not error:
        missing_parts = []
        if not has_sa:
            missing_parts.append("GOOGLE_SERVICE_ACCOUNT_FILE")
        elif not sa_exists:
            missing_parts.append(
                f"GOOGLE_SERVICE_ACCOUNT_FILE (file not found: {cfg['raw_service_account_file']})"
            )
        if not has_sheet_id:
            missing_parts.append("GOOGLE_SPREADSHEET_ID")
        error = f"Missing backend .env configuration: {', '.join(missing_parts)}."
    elif configured and check_live:
        try:
            _, spreadsheet = connect_to_google_sheets()
            connected = True
            spreadsheet_name = spreadsheet.title
            try:
                ws = _with_quota_retry(lambda: spreadsheet.worksheet(worksheet_name))
                worksheet_exists = True
                ws_headers = _with_quota_retry(lambda: ws.row_values(1))
                sc_col = (
                    ws_headers.index("shortcode") + 1
                    if "shortcode" in ws_headers
                    else 2
                )
                col_vals = _with_quota_retry(lambda: ws.col_values(sc_col))
                sheet_record_count = max(0, len(col_vals) - 1)
            except WorksheetNotFound:
                worksheet_exists = False
                sheet_record_count = 0
        except Exception as exc:
            connected = False
            error = str(exc)

    last_sync_count = (
        int(meta["gsheets_last_sync_count"])
        if meta.get("gsheets_last_sync_count")
        and meta["gsheets_last_sync_count"].isdigit()
        else 0
    )

    return {
        "configured": configured,
        "connected": connected,
        "has_service_account_file": has_sa,
        "service_account_file_exists": sa_exists,
        "service_account_email": sa_email,
        "has_spreadsheet_id": has_sheet_id,
        "spreadsheet_name": spreadsheet_name,
        "worksheet_name": worksheet_name,
        "worksheet_exists": worksheet_exists,
        "sheet_record_count": sheet_record_count,
        "last_successful_sync_at": meta.get("gsheets_last_sync_at"),
        "total_records_synced": sheet_record_count
        if sheet_record_count is not None
        else last_sync_count,
        "last_batch_synced_count": last_sync_count,
        "error": error,
        "recent_logs": recent_logs,
    }
