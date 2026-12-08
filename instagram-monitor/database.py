import calendar
import re
import sqlite3
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

DB_NAME = "instagram_monitor.db"
APP_TIMEZONE = ZoneInfo("Asia/Kolkata")
PUBLISHED_DATE_IST_SQL = "date(published_at, '+05:30')"

RESERVED_INSTAGRAM_PATHS = {
    "reel",
    "reels",
    "p",
    "tv",
    "stories",
    "explore",
    "accounts",
    "direct",
    "about",
    "legal",
    "privacy",
    "terms",
    "developer",
    "directory",
    "lite",
    "nametag",
}

USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9._]{1,30}$")


def get_connection():
    conn = sqlite3.connect(DB_NAME, timeout=15.0)
    conn.row_factory = sqlite3.Row
    return conn


def normalize_username(raw_input: str) -> str:
    """Extract and validate an Instagram username from a handle or profile URL."""
    if not raw_input or not isinstance(raw_input, str):
        raise ValueError("Instagram username or profile URL is required.")

    cleaned = raw_input.strip()
    if not cleaned:
        raise ValueError("Instagram username or profile URL is required.")

    # Handle full URLs or instagram.com/username without scheme
    if "instagram.com" in cleaned.lower():
        if not cleaned.lower().startswith(("http://", "https://")):
            cleaned = "https://" + cleaned
        parsed = urlparse(cleaned)
        host = (parsed.netloc or "").lower()
        if "instagram.com" not in host:
            raise ValueError("URL must be an instagram.com profile link.")

        segments = [seg for seg in parsed.path.split("/") if seg]
        if not segments:
            raise ValueError("Instagram URL does not contain a username.")

        candidate = segments[0].lstrip("@").lower()
        if candidate in RESERVED_INSTAGRAM_PATHS:
            raise ValueError(
                f"URL points to '/{candidate}/' rather than an Instagram profile."
            )
    else:
        if "/" in cleaned or cleaned.startswith(("http://", "https://")):
            raise ValueError("Please enter a valid Instagram username or profile URL.")
        candidate = cleaned.lstrip("@").lower()

    if not USERNAME_PATTERN.match(candidate):
        raise ValueError(
            "Invalid Instagram username. Only letters, numbers, periods, and underscores (1-30 chars) are allowed."
        )

    if candidate.startswith(".") or candidate.endswith(".") or ".." in candidate:
        raise ValueError("Invalid Instagram username format.")

    return candidate


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str):
    existing = [
        row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    ]
    if column not in existing:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db():
    conn = get_connection()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            active INTEGER DEFAULT 1,
            created_at TEXT
        )
    """)

    _ensure_column(conn, "accounts", "active", "INTEGER DEFAULT 1")
    _ensure_column(conn, "accounts", "created_at", "TEXT")
    _ensure_column(conn, "accounts", "last_collected_at", "TEXT")
    _ensure_column(conn, "accounts", "last_successful_collection_at", "TEXT")
    _ensure_column(conn, "accounts", "last_collection_status", "TEXT")
    _ensure_column(conn, "accounts", "last_collected_count", "INTEGER DEFAULT 0")
    _ensure_column(conn, "accounts", "last_new_reels_count", "INTEGER DEFAULT 0")
    _ensure_column(conn, "accounts", "last_error", "TEXT")

    conn.execute("""
        CREATE TABLE IF NOT EXISTS reels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            shortcode TEXT UNIQUE NOT NULL,
            username TEXT NOT NULL,
            reel_url TEXT,
            caption TEXT,
            published_at TEXT,
            views INTEGER,
            likes INTEGER,
            comments INTEGER,
            video_url TEXT,
            thumbnail_url TEXT,
            first_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_checked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS collection_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            trigger_type TEXT NOT NULL,
            target_username TEXT,
            status TEXT NOT NULL,
            reels_saved INTEGER DEFAULT 0,
            error_message TEXT,
            started_at TEXT NOT NULL,
            finished_at TEXT
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS collection_jobs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            trigger_type TEXT NOT NULL,
            status TEXT NOT NULL,
            reels_collected INTEGER DEFAULT 0,
            new_reels_count INTEGER DEFAULT 0,
            error_message TEXT,
            attempts INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            started_at TEXT,
            finished_at TEXT
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS integration_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            integration TEXT NOT NULL,
            shortcode TEXT,
            username TEXT,
            status TEXT NOT NULL,
            http_status INTEGER,
            message TEXT,
            created_at TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS monitoring_meta (
            key TEXT PRIMARY KEY,
            value TEXT,
            updated_at TEXT NOT NULL
        )
    """)

    conn.commit()
    conn.close()


def add_account(username: str):
    normalized = normalize_username(username)
    now_iso = datetime.utcnow().isoformat(timespec="seconds")

    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO accounts (
                username, active, created_at, last_collection_status,
                last_collected_count, last_new_reels_count
            )
            VALUES (?, 1, ?, 'pending_first_check', 0, 0)
            """,
            (normalized, now_iso),
        )
        conn.commit()
        return {"status": "success", "username": normalized}
    except sqlite3.IntegrityError:
        return {"status": "exists", "username": normalized}
    finally:
        conn.close()


COLLECTION_STATUS_CANONICAL = {
    "pending_first_check": "pending_first_check",
    "queued": "queued",
    "collecting": "collecting",
    "completed": "completed",
    "no_new_reels": "no_new_reels",
    "failed": "failed",
    "private_account": "private_account",
    "access_restricted": "access_restricted",
    "success": "completed",
    "error": "failed",
    "restricted": "access_restricted",
}

COLLECTION_STATUS_LABELS = {
    "pending_first_check": "Pending first check",
    "queued": "Queued",
    "collecting": "Collecting",
    "completed": "Completed",
    "no_new_reels": "No new Reels found",
    "failed": "Failed",
    "private_account": "Private account",
    "access_restricted": "Access restricted",
}


def normalize_collection_status(raw_status: Optional[str], reel_count: int = 0) -> str:
    if not raw_status:
        return "completed" if reel_count > 0 else "pending_first_check"
    return COLLECTION_STATUS_CANONICAL.get(raw_status.lower(), "pending_first_check")


def get_accounts():
    conn = get_connection()
    rows = conn.execute("SELECT * FROM accounts ORDER BY id").fetchall()
    conn.close()
    return [dict(row) for row in rows]


def get_accounts_with_stats() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute("""
        SELECT
            a.id,
            a.username,
            COALESCE(a.active, 1) AS active,
            a.created_at,
            a.last_collected_at,
            a.last_successful_collection_at,
            a.last_collection_status,
            COALESCE(a.last_collected_count, 0) AS last_collected_count,
            COALESCE(a.last_new_reels_count, 0) AS last_new_reels_count,
            a.last_error,
            COUNT(r.id) AS reel_count,
            MAX(r.published_at) AS latest_reel_at,
            MAX(r.last_checked_at) AS latest_checked_at,
            COALESCE(SUM(COALESCE(r.likes, 0)), 0) AS total_likes,
            COALESCE(SUM(COALESCE(r.comments, 0)), 0) AS total_comments,
            SUM(r.views) AS total_views,
            COUNT(r.views) AS views_available_count
        FROM accounts a
        LEFT JOIN reels r ON LOWER(a.username) = LOWER(r.username)
        GROUP BY a.id
        ORDER BY a.id ASC
    """).fetchall()

    active_job_rows = conn.execute("""
        SELECT * FROM collection_jobs
        WHERE status IN ('queued', 'collecting')
        ORDER BY id DESC
    """).fetchall()
    conn.close()

    active_jobs_by_user: Dict[str, Dict[str, Any]] = {}
    for j in active_job_rows:
        u = j["username"].lower()
        if u not in active_jobs_by_user:
            jd = dict(j)
            jd["status_label"] = COLLECTION_STATUS_LABELS.get(jd["status"], jd["status"])
            active_jobs_by_user[u] = jd

    results = []
    for row in rows:
        item = dict(row)
        item["active"] = bool(item.get("active", 1))
        item["profile_url"] = f"https://www.instagram.com/{item['username']}/"
        if item["last_collected_at"] is None and item["latest_checked_at"] is not None:
            item["last_collected_at"] = item["latest_checked_at"]

        active_job = active_jobs_by_user.get(item["username"].lower())
        canonical = normalize_collection_status(
            active_job["status"] if active_job else item.get("last_collection_status"),
            reel_count=item["reel_count"],
        )
        item["last_collection_status"] = canonical
        item["collection_status_label"] = COLLECTION_STATUS_LABELS.get(
            canonical, "Pending first check"
        )
        item["active_job"] = active_job
        results.append(item)
    return results


def get_account(username: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM accounts WHERE LOWER(username) = LOWER(?)",
        (username.strip().lstrip("@"),),
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def update_account_status(username: str, active: bool) -> Optional[Dict[str, Any]]:
    clean = username.strip().lstrip("@").lower()
    conn = get_connection()
    cursor = conn.execute(
        "UPDATE accounts SET active = ? WHERE LOWER(username) = ?",
        (1 if active else 0, clean),
    )
    conn.commit()
    conn.close()
    if cursor.rowcount == 0:
        return None
    accounts = get_accounts_with_stats()
    for acc in accounts:
        if acc["username"].lower() == clean:
            return acc
    return None


def delete_account(username: str, delete_reels: bool = True) -> Dict[str, Any]:
    clean = username.strip().lstrip("@").lower()
    conn = get_connection()
    deleted_reels = 0
    deleted_jobs = 0
    deleted_account = False
    try:
        conn.execute("BEGIN IMMEDIATE")
        cursor = conn.execute(
            "DELETE FROM accounts WHERE LOWER(username) = ?",
            (clean,),
        )
        deleted_account = cursor.rowcount > 0
        if deleted_account:
            if delete_reels:
                reels_cursor = conn.execute(
                    "DELETE FROM reels WHERE LOWER(username) = ?",
                    (clean,),
                )
                deleted_reels = reels_cursor.rowcount
            jobs_cursor = conn.execute(
                "DELETE FROM collection_jobs WHERE LOWER(username) = ?",
                (clean,),
            )
            deleted_jobs = jobs_cursor.rowcount
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return {
        "deleted": deleted_account,
        "username": clean,
        "deleted_reels": deleted_reels,
        "deleted_jobs": deleted_jobs,
    }


def get_orphan_reels() -> List[Dict[str, Any]]:
    conn = get_connection()
    rows = conn.execute("""
        SELECT * FROM reels
        WHERE LOWER(username) NOT IN (SELECT LOWER(username) FROM accounts)
        ORDER BY id ASC
    """).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def delete_orphan_reels_from_db() -> Dict[str, Any]:
    conn = get_connection()
    deleted_shortcodes: List[str] = []
    orphan_usernames: List[str] = []
    deleted_count = 0
    try:
        conn.execute("BEGIN IMMEDIATE")
        rows = conn.execute("""
            SELECT shortcode, username FROM reels
            WHERE LOWER(username) NOT IN (SELECT LOWER(username) FROM accounts)
            ORDER BY id ASC
        """).fetchall()
        deleted_shortcodes = [r["shortcode"] for r in rows]
        orphan_usernames = sorted({r["username"].lower() for r in rows if r["username"]})
        if rows:
            cursor = conn.execute("""
                DELETE FROM reels
                WHERE LOWER(username) NOT IN (SELECT LOWER(username) FROM accounts)
            """)
            deleted_count = cursor.rowcount
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return {
        "deleted_reels": deleted_count,
        "deleted_shortcodes": deleted_shortcodes,
        "orphan_usernames": orphan_usernames,
    }


def get_account_usernames_set() -> set:
    conn = get_connection()
    rows = conn.execute("SELECT username FROM accounts").fetchall()
    conn.close()
    return {r["username"].strip().lstrip("@").lower() for r in rows if r["username"]}


def update_account_collection_result(
    username: str,
    status: str,
    error: Optional[str] = None,
    reels_collected: int = 0,
    new_reels_count: int = 0,
    update_timestamp: bool = True,
):
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    canonical = normalize_collection_status(status)
    conn = get_connection()

    if canonical in ("queued", "collecting"):
        conn.execute(
            """
            UPDATE accounts
            SET last_collection_status = ?
            WHERE LOWER(username) = LOWER(?)
            """,
            (canonical, username),
        )
    elif canonical in ("completed", "no_new_reels"):
        conn.execute(
            """
            UPDATE accounts
            SET last_collected_at = ?,
                last_successful_collection_at = ?,
                last_collection_status = ?,
                last_collected_count = ?,
                last_new_reels_count = ?,
                last_error = NULL
            WHERE LOWER(username) = LOWER(?)
            """,
            (now_iso, now_iso, canonical, reels_collected, new_reels_count, username),
        )
    else:
        ts_value = now_iso if update_timestamp else None
        if ts_value:
            conn.execute(
                """
                UPDATE accounts
                SET last_collected_at = ?,
                    last_collection_status = ?,
                    last_collected_count = ?,
                    last_new_reels_count = ?,
                    last_error = ?
                WHERE LOWER(username) = LOWER(?)
                """,
                (ts_value, canonical, reels_collected, new_reels_count, error, username),
            )
        else:
            conn.execute(
                """
                UPDATE accounts
                SET last_collection_status = ?,
                    last_error = ?
                WHERE LOWER(username) = LOWER(?)
                """,
                (canonical, error, username),
            )

    conn.commit()
    conn.close()


def get_existing_shortcodes_for_account(username: str) -> set:
    conn = get_connection()
    rows = conn.execute(
        "SELECT shortcode FROM reels WHERE LOWER(username) = LOWER(?)",
        (username.strip().lstrip("@"),),
    ).fetchall()
    conn.close()
    return {row["shortcode"] for row in rows}


def save_reel(reel: Dict[str, Any]):
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO reels (
            shortcode, username, reel_url, caption,
            published_at, views, likes, comments,
            video_url, thumbnail_url
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(shortcode) DO UPDATE SET
            caption = excluded.caption,
            views = excluded.views,
            likes = excluded.likes,
            comments = excluded.comments,
            video_url = excluded.video_url,
            thumbnail_url = excluded.thumbnail_url,
            last_checked_at = CURRENT_TIMESTAMP
        """,
        (
            reel["shortcode"],
            reel["username"].lower(),
            reel.get("reel_url"),
            reel.get("caption"),
            reel.get("published_at"),
            reel.get("views"),
            reel.get("likes"),
            reel.get("comments"),
            reel.get("video_url"),
            reel.get("thumbnail_url"),
        ),
    )
    conn.commit()
    conn.close()


def get_reels():
    conn = get_connection()
    rows = conn.execute(
        "SELECT * FROM reels ORDER BY first_seen_at DESC"
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def get_reel_by_shortcode(shortcode: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    row = conn.execute(
        "SELECT * FROM reels WHERE shortcode = ?",
        (shortcode,),
    ).fetchone()
    conn.close()
    return dict(row) if row else None


def get_reels_by_shortcodes(shortcodes: List[str]) -> List[Dict[str, Any]]:
    if not shortcodes:
        return []
    placeholders = ",".join("?" for _ in shortcodes)
    conn = get_connection()
    rows = conn.execute(
        f"SELECT * FROM reels WHERE shortcode IN ({placeholders}) ORDER BY published_at DESC",
        shortcodes,
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def resolve_date_range(
    date_preset: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """Resolve date presets using the Asia/Kolkata calendar."""
    current_time = now or datetime.now(APP_TIMEZONE)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)
    today = current_time.astimezone(APP_TIMEZONE).date()
    preset = (date_preset or "all").lower().strip()

    if preset in ("all", ""):
        if start_date or end_date:
            return start_date or None, end_date or None
        return None, None
    if preset == "today":
        d = today.isoformat()
        return d, d
    if preset == "yesterday":
        d = (today - timedelta(days=1)).isoformat()
        return d, d
    if preset == "last_7_days":
        return (today - timedelta(days=6)).isoformat(), today.isoformat()
    if preset == "last_30_days":
        return (today - timedelta(days=29)).isoformat(), today.isoformat()
    if preset == "last_90_days":
        return (today - timedelta(days=89)).isoformat(), today.isoformat()
    if preset == "this_month":
        return today.replace(day=1).isoformat(), today.isoformat()
    if preset == "previous_month":
        first_this_month = today.replace(day=1)
        last_prev = first_this_month - timedelta(days=1)
        first_prev = last_prev.replace(day=1)
        return first_prev.isoformat(), last_prev.isoformat()
    if preset == "custom":
        return start_date or None, end_date or None

    raise ValueError(f"Unsupported date_preset: {date_preset}")


def _build_reel_where_clause(
    accounts: Optional[List[str]] = None,
    date_preset: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_likes: Optional[int] = None,
    max_likes: Optional[int] = None,
    min_comments: Optional[int] = None,
    max_comments: Optional[int] = None,
    min_views: Optional[int] = None,
    max_views: Optional[int] = None,
    q: Optional[str] = None,
    has_video: bool = False,
    has_views: bool = False,
) -> Tuple[str, List[Any]]:
    clauses: List[str] = []
    params: List[Any] = []

    if accounts:
        cleaned_accounts = [a.strip().lstrip("@").lower() for a in accounts if a.strip()]
        if cleaned_accounts:
            placeholders = ",".join("?" for _ in cleaned_accounts)
            clauses.append(f"LOWER(username) IN ({placeholders})")
            params.extend(cleaned_accounts)

    resolved_start, resolved_end = resolve_date_range(date_preset, start_date, end_date)
    if resolved_start:
        clauses.append(f"published_at IS NOT NULL AND {PUBLISHED_DATE_IST_SQL} >= ?")
        params.append(resolved_start)
    if resolved_end:
        clauses.append(f"published_at IS NOT NULL AND {PUBLISHED_DATE_IST_SQL} <= ?")
        params.append(resolved_end)

    if min_likes is not None:
        clauses.append("COALESCE(likes, 0) >= ?")
        params.append(min_likes)
    if max_likes is not None:
        clauses.append("COALESCE(likes, 0) <= ?")
        params.append(max_likes)

    if min_comments is not None:
        clauses.append("COALESCE(comments, 0) >= ?")
        params.append(min_comments)
    if max_comments is not None:
        clauses.append("COALESCE(comments, 0) <= ?")
        params.append(max_comments)

    if min_views is not None:
        clauses.append("views IS NOT NULL AND views >= ?")
        params.append(min_views)
    if max_views is not None:
        clauses.append("views IS NOT NULL AND views <= ?")
        params.append(max_views)

    if has_video:
        clauses.append("video_url IS NOT NULL AND TRIM(video_url) != ''")
    if has_views:
        clauses.append("views IS NOT NULL")

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        clauses.append("(LOWER(COALESCE(caption, '')) LIKE LOWER(?) OR LOWER(username) LIKE LOWER(?))")
        params.extend([pattern, pattern])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, params


SORT_OPTIONS = {
    "newest": "COALESCE(published_at, first_seen_at) DESC, id DESC",
    "oldest": "COALESCE(published_at, first_seen_at) ASC, id ASC",
    "most_likes": "COALESCE(likes, -1) DESC, COALESCE(published_at, '') DESC",
    "least_likes": "COALESCE(likes, 0) ASC, COALESCE(published_at, '') DESC",
    "most_comments": "COALESCE(comments, -1) DESC, COALESCE(published_at, '') DESC",
    "most_views": "CASE WHEN views IS NULL THEN 1 ELSE 0 END ASC, views DESC, COALESCE(published_at, '') DESC",
}


def search_reels(
    accounts: Optional[List[str]] = None,
    date_preset: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    min_likes: Optional[int] = None,
    max_likes: Optional[int] = None,
    min_comments: Optional[int] = None,
    max_comments: Optional[int] = None,
    min_views: Optional[int] = None,
    max_views: Optional[int] = None,
    q: Optional[str] = None,
    has_video: bool = False,
    has_views: bool = False,
    sort_by: str = "newest",
    page: int = 1,
    page_size: int = 24,
    paginate: bool = True,
) -> Dict[str, Any]:
    if sort_by not in SORT_OPTIONS:
        raise ValueError(f"Unsupported sort_by option: {sort_by}")

    where_sql, params = _build_reel_where_clause(
        accounts=accounts,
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
    )

    order_sql = SORT_OPTIONS[sort_by]
    conn = get_connection()

    agg_row = conn.execute(
        f"""
        SELECT
            COUNT(*) AS total,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS total_likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS total_comments,
            SUM(views) AS total_views,
            COUNT(views) AS views_available_count
        FROM reels
        {where_sql}
        """,
        params,
    ).fetchone()

    total = agg_row["total"]

    if paginate:
        safe_page_size = max(1, min(page_size, 200))
        total_pages = max(1, (total + safe_page_size - 1) // safe_page_size)
        safe_page = max(1, min(page, total_pages))
        offset = (safe_page - 1) * safe_page_size
        rows = conn.execute(
            f"""
            SELECT * FROM reels
            {where_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            [*params, safe_page_size, offset],
        ).fetchall()
    else:
        safe_page = 1
        safe_page_size = total or 1
        total_pages = 1
        rows = conn.execute(
            f"""
            SELECT * FROM reels
            {where_sql}
            ORDER BY {order_sql}
            """,
            params,
        ).fetchall()

    conn.close()

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "page": safe_page,
        "page_size": safe_page_size,
        "total_pages": total_pages,
        "summary": {
            "total_likes": agg_row["total_likes"],
            "total_comments": agg_row["total_comments"],
            "total_views": agg_row["total_views"],
            "views_available_count": agg_row["views_available_count"],
        },
    }


def get_analytics_overview() -> Dict[str, Any]:
    conn = get_connection()

    account_stats = conn.execute("""
        SELECT
            COUNT(*) AS total_accounts,
            SUM(CASE WHEN COALESCE(active, 1) = 1 THEN 1 ELSE 0 END) AS active_accounts
        FROM accounts
    """).fetchone()

    reel_stats = conn.execute("""
        SELECT
            COUNT(*) AS total_reels,
            SUM(CASE WHEN date(first_seen_at, '+05:30') = date('now', '+05:30') THEN 1 ELSE 0 END) AS reels_collected_today,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS total_likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS total_comments,
            SUM(views) AS total_views,
            COUNT(views) AS views_available_count,
            AVG(likes) AS avg_likes,
            AVG(comments) AS avg_comments
        FROM reels
    """).fetchone()

    reels_over_time_rows = conn.execute("""
        SELECT
            date(published_at, '+05:30') AS date,
            COUNT(*) AS reels_count,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS comments,
            SUM(views) AS views
        FROM reels
        WHERE published_at IS NOT NULL
        GROUP BY date(published_at, '+05:30')
        ORDER BY date ASC
    """).fetchall()

    collected_over_time_rows = conn.execute("""
        SELECT
            date(first_seen_at, '+05:30') AS date,
            COUNT(*) AS collected_count
        FROM reels
        WHERE first_seen_at IS NOT NULL
        GROUP BY date(first_seen_at, '+05:30')
        ORDER BY date ASC
    """).fetchall()

    top_accounts_rows = conn.execute("""
        SELECT
            username,
            COUNT(*) AS reel_count,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS total_likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS total_comments,
            SUM(views) AS total_views,
            COUNT(views) AS views_available_count,
            ROUND(AVG(COALESCE(likes, 0)), 1) AS avg_likes
        FROM reels
        GROUP BY LOWER(username)
        ORDER BY total_likes DESC, reel_count DESC
        LIMIT 8
    """).fetchall()

    top_reels_rows = conn.execute("""
        SELECT * FROM reels
        ORDER BY COALESCE(likes, 0) DESC, COALESCE(comments, 0) DESC
        LIMIT 6
    """).fetchall()

    conn.close()

    return {
        "summary": {
            "total_accounts": account_stats["total_accounts"] or 0,
            "active_accounts": account_stats["active_accounts"] or 0,
            "total_reels": reel_stats["total_reels"] or 0,
            "reels_collected_today": reel_stats["reels_collected_today"] or 0,
            "total_likes": reel_stats["total_likes"] or 0,
            "total_comments": reel_stats["total_comments"] or 0,
            "total_views": reel_stats["total_views"],
            "views_available_count": reel_stats["views_available_count"] or 0,
            "avg_likes": round(reel_stats["avg_likes"] or 0, 1),
            "avg_comments": round(reel_stats["avg_comments"] or 0, 1),
        },
        "reels_over_time": [dict(r) for r in reels_over_time_rows],
        "collected_over_time": [dict(r) for r in collected_over_time_rows],
        "top_accounts": [dict(r) for r in top_accounts_rows],
        "top_reels": [dict(r) for r in top_reels_rows],
    }


def get_analytics_details(
    accounts: Optional[List[str]] = None,
    date_preset: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    where_sql, params = _build_reel_where_clause(
        accounts=accounts,
        date_preset=date_preset,
        start_date=start_date,
        end_date=end_date,
    )
    conn = get_connection()

    top_by_likes = conn.execute(
        f"""
        SELECT * FROM reels
        {where_sql}
        ORDER BY COALESCE(likes, -1) DESC, COALESCE(published_at, '') DESC
        LIMIT 10
        """,
        params,
    ).fetchall()

    top_by_comments = conn.execute(
        f"""
        SELECT * FROM reels
        {where_sql}
        ORDER BY COALESCE(comments, -1) DESC, COALESCE(published_at, '') DESC
        LIMIT 10
        """,
        params,
    ).fetchall()

    views_where = (
        f"{where_sql} AND views IS NOT NULL"
        if where_sql
        else "WHERE views IS NOT NULL"
    )
    top_by_views = conn.execute(
        f"""
        SELECT * FROM reels
        {views_where}
        ORDER BY views DESC, COALESCE(published_at, '') DESC
        LIMIT 10
        """,
        params,
    ).fetchall()

    account_breakdown = conn.execute(
        f"""
        SELECT
            username,
            COUNT(*) AS reel_count,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS total_likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS total_comments,
            ROUND(AVG(COALESCE(likes, 0)), 1) AS avg_likes,
            ROUND(AVG(COALESCE(comments, 0)), 1) AS avg_comments,
            SUM(views) AS total_views,
            COUNT(views) AS views_available_count
        FROM reels
        {where_sql}
        GROUP BY LOWER(username)
        ORDER BY reel_count DESC, total_likes DESC
        """,
        params,
    ).fetchall()

    pub_where = (
        f"{where_sql} AND published_at IS NOT NULL"
        if where_sql
        else "WHERE published_at IS NOT NULL"
    )
    daily_trends = conn.execute(
        f"""
        SELECT
            date(published_at, '+05:30') AS date,
            COUNT(*) AS reels_count,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS comments,
            SUM(views) AS views
        FROM reels
        {pub_where}
        GROUP BY date(published_at, '+05:30')
        ORDER BY date ASC
        """,
        params,
    ).fetchall()

    weekly_trends = conn.execute(
        f"""
        SELECT
            strftime('%Y-W%W', date(published_at, '+05:30')) AS week,
            MIN(date(published_at, '+05:30')) AS week_start,
            COUNT(*) AS reels_count,
            COALESCE(SUM(COALESCE(likes, 0)), 0) AS likes,
            COALESCE(SUM(COALESCE(comments, 0)), 0) AS comments,
            SUM(views) AS views
        FROM reels
        {pub_where}
        GROUP BY strftime('%Y-W%W', date(published_at, '+05:30'))
        ORDER BY week ASC
        """,
        params,
    ).fetchall()

    conn.close()

    return {
        "top_by_likes": [dict(r) for r in top_by_likes],
        "top_by_comments": [dict(r) for r in top_by_comments],
        "top_by_views": [dict(r) for r in top_by_views],
        "account_breakdown": [dict(r) for r in account_breakdown],
        "daily_trends": [dict(r) for r in daily_trends],
        "weekly_trends": [dict(r) for r in weekly_trends],
    }


def start_collection_run(trigger_type: str, target_username: Optional[str] = None) -> int:
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    cursor = conn.execute(
        """
        INSERT INTO collection_runs (trigger_type, target_username, status, started_at)
        VALUES (?, ?, 'running', ?)
        """,
        (trigger_type, target_username, now_iso),
    )
    run_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return run_id


def finish_collection_run(
    run_id: int,
    status: str,
    reels_saved: int = 0,
    error_message: Optional[str] = None,
):
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    conn.execute(
        """
        UPDATE collection_runs
        SET status = ?, reels_saved = ?, error_message = ?, finished_at = ?
        WHERE id = ?
        """,
        (status, reels_saved, error_message, now_iso, run_id),
    )
    conn.commit()
    conn.close()


def set_monitoring_meta(key: str, value: Optional[str]):
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO monitoring_meta (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        """,
        (key, value, now_iso),
    )
    conn.commit()
    conn.close()


def _format_job_row(row: sqlite3.Row) -> Dict[str, Any]:
    item = dict(row)
    canonical = normalize_collection_status(item.get("status"))
    item["status"] = canonical
    item["status_label"] = COLLECTION_STATUS_LABELS.get(canonical, canonical)
    return item


def get_active_collection_job_for_account(username: str) -> Optional[Dict[str, Any]]:
    clean = username.strip().lstrip("@").lower()
    conn = get_connection()
    row = conn.execute(
        """
        SELECT * FROM collection_jobs
        WHERE LOWER(username) = ? AND status IN ('queued', 'collecting')
        ORDER BY id DESC LIMIT 1
        """,
        (clean,),
    ).fetchone()
    conn.close()
    return _format_job_row(row) if row else None


def create_collection_job(username: str, trigger_type: str) -> Dict[str, Any]:
    clean = username.strip().lstrip("@").lower()
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    cursor = conn.execute(
        """
        INSERT INTO collection_jobs (
            username, trigger_type, status, reels_collected, new_reels_count,
            attempts, created_at
        )
        VALUES (?, ?, 'queued', 0, 0, 0, ?)
        """,
        (clean, trigger_type, now_iso),
    )
    job_id = cursor.lastrowid
    conn.execute(
        """
        UPDATE accounts
        SET last_collection_status = 'queued'
        WHERE LOWER(username) = ?
        """,
        (clean,),
    )
    row = conn.execute(
        "SELECT * FROM collection_jobs WHERE id = ?", (job_id,)
    ).fetchone()
    conn.commit()
    conn.close()
    return _format_job_row(row)


def mark_collection_job_started(job_id: int, attempts: int = 1):
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    row = conn.execute(
        "SELECT username FROM collection_jobs WHERE id = ?", (job_id,)
    ).fetchone()
    conn.execute(
        """
        UPDATE collection_jobs
        SET status = 'collecting',
            attempts = ?,
            started_at = COALESCE(started_at, ?)
        WHERE id = ?
        """,
        (attempts, now_iso, job_id),
    )
    if row:
        conn.execute(
            """
            UPDATE accounts
            SET last_collection_status = 'collecting'
            WHERE LOWER(username) = LOWER(?)
            """,
            (row["username"],),
        )
    conn.commit()
    conn.close()


def finish_collection_job(
    job_id: int,
    status: str,
    reels_collected: int = 0,
    new_reels_count: int = 0,
    error_message: Optional[str] = None,
    attempts: int = 1,
) -> Optional[Dict[str, Any]]:
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    canonical = normalize_collection_status(status)
    conn = get_connection()
    conn.execute(
        """
        UPDATE collection_jobs
        SET status = ?,
            reels_collected = ?,
            new_reels_count = ?,
            error_message = ?,
            attempts = ?,
            finished_at = ?
        WHERE id = ?
        """,
        (
            canonical,
            reels_collected,
            new_reels_count,
            error_message,
            attempts,
            now_iso,
            job_id,
        ),
    )
    row = conn.execute(
        "SELECT * FROM collection_jobs WHERE id = ?", (job_id,)
    ).fetchone()
    conn.commit()
    conn.close()
    return _format_job_row(row) if row else None


def get_collection_jobs(
    username: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 50,
) -> List[Dict[str, Any]]:
    clauses: List[str] = []
    params: List[Any] = []
    if username:
        clauses.append("LOWER(username) = LOWER(?)")
        params.append(username.strip().lstrip("@"))
    if status:
        clauses.append("status = ?")
        params.append(status.strip().lower())
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    conn = get_connection()
    rows = conn.execute(
        f"SELECT * FROM collection_jobs {where_sql} ORDER BY id DESC LIMIT ?",
        [*params, max(1, min(limit, 200))],
    ).fetchall()
    conn.close()
    return [_format_job_row(r) for r in rows]


def get_account_collection_status_data(username: str) -> Optional[Dict[str, Any]]:
    clean = username.strip().lstrip("@").lower()
    accounts = get_accounts_with_stats()
    account = next((a for a in accounts if a["username"].lower() == clean), None)
    if not account:
        return None
    recent_jobs = get_collection_jobs(username=clean, limit=10)
    return {
        "username": account["username"],
        "active": account["active"],
        "reel_count": account["reel_count"],
        "collection_status": account["last_collection_status"],
        "collection_status_label": account["collection_status_label"],
        "last_collected_at": account["last_collected_at"],
        "last_successful_collection_at": account["last_successful_collection_at"],
        "last_collected_count": account["last_collected_count"],
        "last_new_reels_count": account["last_new_reels_count"],
        "last_error": account["last_error"],
        "active_job": account["active_job"],
        "recent_jobs": recent_jobs,
    }


def reconcile_interrupted_collection_jobs():
    """Recover any queued/collecting jobs left orphaned after an abrupt process shutdown."""
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    orphaned = conn.execute(
        "SELECT id, username FROM collection_jobs WHERE status IN ('queued', 'collecting')"
    ).fetchall()
    if orphaned:
        conn.execute(
            """
            UPDATE collection_jobs
            SET status = 'failed',
                error_message = 'Interrupted by server restart',
                finished_at = ?
            WHERE status IN ('queued', 'collecting')
            """,
            (now_iso,),
        )
        for row in orphaned:
            conn.execute(
                """
                UPDATE accounts
                SET last_collection_status = 'failed',
                    last_error = 'Previous collection job was interrupted by server restart.'
                WHERE LOWER(username) = LOWER(?)
                  AND last_collection_status IN ('queued', 'collecting')
                """,
                (row["username"],),
            )
    conn.execute(
        """
        UPDATE accounts
        SET last_collection_status = CASE
            WHEN (SELECT COUNT(*) FROM reels r WHERE LOWER(r.username) = LOWER(accounts.username)) > 0
            THEN 'completed'
            ELSE 'pending_first_check'
        END
        WHERE last_collection_status IN ('queued', 'collecting')
        """
    )
    conn.commit()
    conn.close()


def get_monitoring_status_data() -> Dict[str, Any]:
    conn = get_connection()

    running_rows = conn.execute(
        "SELECT * FROM collection_runs WHERE status = 'running' ORDER BY id DESC"
    ).fetchall()

    active_job_rows = conn.execute(
        "SELECT * FROM collection_jobs WHERE status IN ('queued', 'collecting') ORDER BY id ASC"
    ).fetchall()

    recent_job_rows = conn.execute(
        "SELECT * FROM collection_jobs ORDER BY id DESC LIMIT 20"
    ).fetchall()

    last_success_run = conn.execute(
        """
        SELECT finished_at, started_at FROM collection_runs
        WHERE status IN ('success', 'partial_error')
        ORDER BY id DESC LIMIT 1
        """
    ).fetchone()

    last_success_job = conn.execute(
        """
        SELECT finished_at, started_at FROM collection_jobs
        WHERE status IN ('completed', 'no_new_reels')
        ORDER BY id DESC LIMIT 1
        """
    ).fetchone()

    last_run = conn.execute(
        "SELECT * FROM collection_runs ORDER BY id DESC LIMIT 1"
    ).fetchone()

    recent_runs = conn.execute(
        "SELECT * FROM collection_runs ORDER BY id DESC LIMIT 10"
    ).fetchall()

    account_errors = conn.execute(
        """
        SELECT username, last_collected_at, last_collection_status, last_error
        FROM accounts
        WHERE last_error IS NOT NULL AND TRIM(last_error) != ''
        ORDER BY last_collected_at DESC
        """
    ).fetchall()

    meta_rows = conn.execute("SELECT key, value, updated_at FROM monitoring_meta").fetchall()
    conn.close()

    meta = {r["key"]: r["value"] for r in meta_rows}
    meta_updated = {r["key"]: r["updated_at"] for r in meta_rows}

    active_jobs = [_format_job_row(r) for r in active_job_rows]
    recent_jobs = [_format_job_row(r) for r in recent_job_rows]

    ts_candidates = []
    if last_success_run:
        ts_candidates.append(last_success_run["finished_at"] or last_success_run["started_at"])
    if last_success_job:
        ts_candidates.append(last_success_job["finished_at"] or last_success_job["started_at"])
    last_successful_collection_at = max((t for t in ts_candidates if t), default=None)

    return {
        "collection_in_progress": len(running_rows) > 0 or len(active_jobs) > 0,
        "active_jobs_count": len(active_jobs),
        "queued_jobs_count": sum(1 for j in active_jobs if j["status"] == "queued"),
        "collecting_jobs_count": sum(1 for j in active_jobs if j["status"] == "collecting"),
        "active_jobs": active_jobs,
        "recent_jobs": recent_jobs,
        "running_tasks": [dict(r) for r in running_rows],
        "last_successful_collection_at": last_successful_collection_at,
        "last_run": dict(last_run) if last_run else None,
        "next_scheduled_collection_at": meta.get("next_scheduled_collection_at"),
        "scheduler_heartbeat_at": meta_updated.get("next_scheduled_collection_at")
        or meta.get("scheduler_heartbeat_at"),
        "account_errors": [dict(r) for r in account_errors],
        "recent_runs": [dict(r) for r in recent_runs],
    }


def log_integration_event(
    integration: str,
    status: str,
    shortcode: Optional[str] = None,
    username: Optional[str] = None,
    http_status: Optional[int] = None,
    message: Optional[str] = None,
):
    now_iso = datetime.utcnow().isoformat(timespec="seconds")
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO integration_logs (
            integration, shortcode, username, status, http_status, message, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (integration, shortcode, username, status, http_status, message, now_iso),
    )
    conn.commit()
    conn.close()


def get_monitoring_meta_dict() -> Dict[str, Optional[str]]:
    conn = get_connection()
    rows = conn.execute("SELECT key, value FROM monitoring_meta").fetchall()
    conn.close()
    return {r["key"]: r["value"] for r in rows}


def get_integration_logs(
    limit: int = 25, integration: Optional[str] = None
) -> List[Dict[str, Any]]:
    conn = get_connection()
    if integration:
        rows = conn.execute(
            "SELECT * FROM integration_logs WHERE integration = ? ORDER BY id DESC LIMIT ?",
            (integration, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM integration_logs ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    conn.close()
    return [dict(r) for r in rows]
