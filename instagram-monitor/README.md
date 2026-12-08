# ReelRadar

**Monitor public Instagram Reels, understand performance, and export collected insights from one operational dashboard.**

ReelRadar is a full-stack Instagram Reel monitoring and analytics system built with Python, FastAPI, SQLite, React, and Google Sheets. It adds selected Instagram accounts, collects publicly accessible video metadata, stores historical records locally, presents account and Reel analytics, supports custom filtering and CSV/Sheets export, and tracks collection activity.

## Table of Contents

- [Project Context](#project-context)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Application Workflow](#application-workflow)
- [API Documentation](#api-documentation)
- [Database Documentation](#database-documentation)
- [Timezone and Date Handling](#timezone-and-date-handling)
- [Google Sheets Integration](#google-sheets-integration)
- [Security and Limitations](#security-and-limitations)
- [Testing and Troubleshooting](#testing-and-troubleshooting)
- [Future Enhancements](#future-enhancements)

## Project Context

### Problem Statement

Monitoring Reels across several Instagram accounts is repetitive and difficult to sustain in a spreadsheet or manual review process. ReelRadar organizes collection, metadata updates, account status, filtering, and export into a single local application.

### Project Objectives

- Add and manage Instagram accounts.
- Collect publicly accessible Reel metadata on demand or every 30 minutes.
- Preserve Reel records and refresh available engagement metrics.
- Search, filter, paginate, and visualize collected data.
- Export selected or filtered records to CSV or Google Sheets.
- Track collection jobs and failures for operational visibility.

### Intended Users and Use Cases

- **Internship evaluators and developers:** Review architecture and test implementation.
- **Social media analysts:** Maintain a local Reel dataset and compare engagement.
- **Marketing teams:** Export campaign or account Reels to Google Sheets.
- **Account managers:** Identify top Reels and monitor collection health.

### Why It Is Useful

ReelRadar centralizes public Reel metadata rather than requiring repeated manual checks. Missing view counts are preserved as missing values instead of being converted to zero, and Reels are identified by Instagram shortcode to prevent duplicate local records.

### Internship Project

| Field | Placeholder |
|---|---|
| Developer name | **[Enter developer name]** |
| Internship organization | **[Enter organization name]** |
| Project mentor | **[Enter mentor name]** |
| Internship duration | **[Enter duration, for example: MMM YYYY - MMM YYYY]** |

## Key Features

### Implemented

| Feature | Implementation |
|---|---|
| Instagram account management | Add accounts by username or Instagram profile URL, activate/deactivate monitoring, view account statistics, and delete accounts. |
| Reel collection | Instaloader retrieves public video posts and stores them as Reels. |
| Metadata extraction | Captures shortcode, Reel URL, caption, publication date, likes, comments, views when available, video URL, and thumbnail URL. |
| Reel library | Paginated Reel cards with grid/list presentation and a detailed Reel modal. |
| Dashboard analytics | Account totals, collected-today totals, likes, comments, views, engagement averages, trends, top accounts, and top Reels. |
| Custom search | Filters by accounts, date preset or custom date range, likes, comments, views, caption/username text, video presence, and view availability. |
| Sorting and pagination | Newest, oldest, most/least likes, most comments, and most views; 1-200 results per page. |
| Manual collection | Collect one account or all active accounts from the UI or API. |
| Scheduled collection | Embedded FastAPI scheduler runs every 30 minutes and queues active accounts. |
| Collection job tracking | Records queued, collecting, completed, no-new-Reel, failed, private-account, and access-restricted states. |
| CSV export | Downloads all filtered or selected Reels as UTF-8 CSV. |
| Google Sheets integration | Service-account authentication, configurable spreadsheet/worksheet, insert/update sync, selected export, and filtered export. |
| Duplicate prevention | Existing rows are identified by Instagram shortcode. |
| Clickable Reel video links | Writes `=HYPERLINK(<video_url_cell>, "Open Video")` into the `Video Link` column. |
| Account deletion cleanup | Deletes the account, its Reels, collection jobs, and matching worksheet rows when Reel deletion is enabled. |
| Orphan cleanup | Inspect and remove SQLite Reels or worksheet rows that no longer belong to a tracked account. |
| Thumbnail proxy | Backend proxies an Instagram thumbnail URL for safe frontend display and short caching. |

### Scheduled Google Sheets Sync Status

Google Sheets synchronization is **implemented as a manual API/UI operation**. Collection scheduling does not currently synchronize collected Reels to Google Sheets automatically. The UI provides full sync and filtered/selected export actions.

### Planned

The items in [Future Enhancements](#future-enhancements) are proposals only and are not implemented features.

## Technology Stack

| Area | Technology | Purpose |
|---|---|---|
| Frontend | React 18, TypeScript | Interactive, typed single-page dashboard. |
| UI and charts | Tailwind CSS 4, Recharts, Lucide React | Responsive presentation, icons, and analytics charts. |
| Frontend build | Vite 6 | Development server and optimized production build. |
| Backend | Python, FastAPI, Pydantic | REST API, request validation, health and OpenAPI documentation. |
| Server | Uvicorn | ASGI HTTP server on Windows. |
| Database | SQLite | Lightweight local persistence with no separate database server. |
| Instagram collection | Instaloader | Reads public Instagram profile/Reel metadata without downloading media files. |
| Background work | Python `threading.Queue`, APScheduler | Sequential collection jobs and 30-minute scheduling. |
| HTTP | HTTPX | Health-related thumbnail proxy and standalone integration support. |
| Google Sheets | `gspread`, `google-auth` | Service-account authentication and worksheet operations. |
| Data formatting | pandas | Reel DataFrame normalization and shortcode deduplication. |
| Configuration | `python-dotenv` | Loads `.env` variables for backend configuration. |
| Development tools | npm, TypeScript compiler, PowerShell | Frontend dependency/build tooling and Windows setup. |

The backend dependencies are pinned in `requirements.txt`. The project also contains a standalone optional n8n webhook script, but no n8n route or frontend integration is currently part of the main application flow.

## System Architecture

```mermaid
flowchart LR
    IG[Instagram public account data]
    COL[Python collection layer<br/>Instaloader + collector.py]
    JM[Collection job manager]
    SCH{Collection workflow}
    MS[Manual collection<br/>FastAPI endpoint]
    AS[Embedded 30-minute<br/>APScheduler]
    ST[Standalone<br/>scheduler.py]
    API[FastAPI backend<br/>main.py]
    DB[(SQLite<br/>instagram_monitor.db)]
    UI[React frontend dashboard]
    GS[Google Sheets<br/>gspread service account]

    IG --> COL
    MS --> JM
    AS --> JM
    ST --> COL
    SCH --- MS
    SCH --- AS
    JM --> COL
    COL --> API
    API <--> DB
    API <--> UI
    API --> GS
    GS --> API
```

Collection behavior:

1. The frontend sends manual collection requests to FastAPI.
2. FastAPI enqueues jobs in `job_manager.py`.
3. A sequential background worker invokes the Instaloader collector.
4. The collector refreshes/save Reel rows in SQLite.
5. The React dashboard reads account, Reel, collection, and analytics data through FastAPI.
6. Google Sheets export/sync is invoked explicitly through the frontend or API.

## Project Structure

```text
instagram-monitor/
|-- main.py                 # FastAPI app, endpoints, lifespan, scheduler
|-- database.py             # SQLite initialization and all database queries
|-- collector.py            # Instaloader public Reel collection
|-- job_manager.py          # Queue, worker, retry, and duplicate-job handling
|-- scheduler.py            # Standalone blocking 30-minute scheduler
|-- google_sheets.py        # Google Sheets authentication, sync, export, cleanup
|-- latest_reel.py          # Diagnostic: prints the latest Reel from SQLite
|-- send_to_n8n.py          # Standalone optional webhook utility
|-- test_collector.py       # Manual/live collector diagnostic script
|-- test_database.py        # Manual SQLite cleanup script
|-- instagram_monitor.db    # SQLite database
|-- requirements.txt        # Pinned backend dependencies
|-- .env.example            # Backend environment template
|-- .env                    # Local backend secrets/configuration (do not commit)
|-- service-account.json    # Local Google credentials (do not commit)
|-- .scheduler.lock         # Cross-process scheduler lock
|-- README.md
|-- venv/                   # Local Python virtual environment
|-- frontend/
    |-- index.html
    |-- package.json
    |-- package-lock.json
    |-- vite.config.ts
    |-- .env.example
    |-- public/
    |-- src/
        |-- App.tsx
        |-- main.tsx
        |-- index.css
        |-- components/
        |   |-- layout/
        |   |-- modals/
        |   |-- reels/
        |   `-- ui/
        |-- lib/
        |-- pages/
        |-- services/api.ts
        `-- types/index.ts
```

Important frontend pages:

- **Overview:** system summary and top accounts/Reels.
- **Instagram Accounts:** account activation, collection, status, and deletion.
- **Reel Library:** Reel browsing and details.
- **Custom Search:** advanced filtering and export.
- **Analytics:** date/account-filtered rankings and trends.
- **Integrations:** Google Sheets status and export actions.
- **Settings:** backend/scheduler status, collection logs, and orphan maintenance.

## Installation and Setup

### Prerequisites

- Windows 11
- 64-bit Python 3; the existing local environment was created with Python 3.14.6
- Node.js and npm
- Internet access
- A Google Cloud service account and an accessible Google Spreadsheet
- Public Instagram accounts for reliable unauthenticated collection

### 1. Obtain the Project

Open PowerShell and move to the project directory:

```powershell
cd C:\path\to\ReelRadar\instagram-monitor
```

If obtained through Git:

```powershell
git clone <repository-url>
cd ReelRadar\instagram-monitor
```

### 2. Create the Python Environment

```powershell
py -3.14 -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

If PowerShell blocks activation:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

To reproduce on an available Python version, replace `-3.14` with the installed Python launcher version, for example `py -3.12 -m venv venv`.

### 3. Install Backend Dependencies

```powershell
python -m pip install -r requirements.txt
```

This installs the pinned backend dependencies listed in `requirements.txt`.

### 4. Install Frontend Dependencies

```powershell
cd frontend
npm install
cd ..
```

Use `npm ci` instead of `npm install` after a clean checkout when `package-lock.json` will be retained.

### 5. Configure Environment Variables

Copy and edit the backend template:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set:

```env
GOOGLE_SERVICE_ACCOUNT_FILE=service-account.json
GOOGLE_SPREADSHEET_ID=<spreadsheet-id>
GOOGLE_WORKSHEET_NAME=Reels
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Copy the frontend template if needed:

```powershell
Copy-Item frontend\.env.example frontend\.env
notepad frontend\.env
```

Default frontend API URL:

```env
VITE_API_BASE_URL=https://reelradar-qphp.onrender.com
```

For local frontend development, this environment variable may instead be set to `http://127.0.0.1:8000`. If it is unset, the frontend falls back to `http://127.0.0.1:8000`.

### 6. Configure Google Sheets Securely

1. Create or select a Google Cloud project.
2. Enable the **Google Sheets API**.
3. Create a Google Cloud service account.
4. Download a JSON key.
5. Save the key locally as `service-account.json` in the backend project directory.
6. Create or open the target Spreadsheet.
7. Copy the Spreadsheet ID from `https://docs.google.com/spreadsheets/d/<spreadsheet-id>/edit`.
8. Share the Spreadsheet with the service account `client_email`, granting **Editor** access.

Do not commit or paste the JSON key, private key, access token, `.env`, or real Spreadsheet ID into source code or documentation.

### 7. Start the Backend

In one PowerShell terminal:

```powershell
cd C:\path\to\ReelRadar\instagram-monitor
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The embedded scheduler starts with FastAPI and runs collection every 30 minutes.

### 8. Start the Frontend

In a second terminal:

```powershell
cd C:\path\to\ReelRadar\instagram-monitor\frontend
npm run dev
```

Open `http://127.0.0.1:5173`.

Optional standalone scheduler:

```powershell
cd C:\path\to\ReelRadar\instagram-monitor
.\venv\Scripts\Activate.ps1
python scheduler.py
```

Do not run both scheduler implementations at the same time unless intentional; the `.scheduler.lock` file prevents duplicate scheduler instances across processes.

## Application Workflow

1. **Add an Instagram account**
   - Open **Instagram Accounts** and use **Add Account**.
   - Enter `username` or `https://www.instagram.com/username/`.
   - ReelRadar normalizes the value and queues an initial collection.

2. **Collect Reels**
   - Use **Collect** for one account or **Collect All** for active accounts.
   - Collection is background-queued and prevents duplicate in-progress jobs for the same account.

3. **View Reel information**
   - Open **Reel Library** or select a Reel card.
   - View caption, publication date, engagement metrics, media URL, and thumbnail details.

4. **Filter and search**
   - Open **Custom Search**.
   - Combine account, date, engagement, text, video, and view-availability filters.
   - Search matches caption text and username.

5. **Monitor account activity**
   - Open **Instagram Accounts** or **Settings**.
   - Review active state, latest collection, Reel count, collection status, recent jobs, and errors.

6. **Synchronize to Google Sheets**
   - Open **Export & Integrations** or use Custom Search.
   - Sync all SQLite Reels or export filtered/selected Reels.
   - Ensure the Spreadsheet is shared with the service account.

7. **Open video links**
   - In Google Sheets, use the `Video Link` formula column.
   - Clicking **Open Video** opens the stored Instagram video URL.

8. **Delete an account**
   - Choose delete in **Instagram Accounts**.
   - With Reel deletion enabled, ReelRadar removes matching Reels from SQLite and matching rows from Google Sheets.

## API Documentation

Interactive documentation is available at `http://127.0.0.1:8000/docs` when the backend is running.

### Core and Account Endpoints

| Method | Path | Purpose | Parameters |
|---|---|---|---|
| `GET` | `/` | API status | None |
| `GET` | `/health` | Health check | None |
| `POST` | `/accounts/add` | Add account and queue initial collection | JSON: `{"username":"example"}` |
| `GET` | `/accounts` | List accounts and aggregate Reel statistics | None |
| `GET` | `/accounts/{username}/collection-status` | Account status and recent jobs | Path: `username` |
| `PATCH` | `/accounts/{username}` | Activate/deactivate an account | JSON: `{"active":true}` |
| `DELETE` | `/accounts/{username}?delete_reels=true` | Delete account and optionally associated Reels/jobs/sheet rows | Path: `username`; query: `delete_reels` |

Examples:

```http
POST /accounts/add
Content-Type: application/json

{"username":"instagram"}
```

```json
{
  "status": "success",
  "username": "instagram",
  "collection_queued": true,
  "job": null,
  "message": "Account added successfully. Automatic collection has been queued."
}
```

The `job` value becomes the collection job object after it is queued.

### Collection and Monitoring Endpoints

| Method | Path | Purpose | Parameters |
|---|---|---|---|
| `POST` | `/accounts/{username}/collect` | Queue one account collection | `limit=1..50`, default `15` |
| `POST` | `/accounts/collect-all` | Queue all active accounts | `limit=1..50`, default `15` |
| `POST` | `/collect` | Alias for collect-all | `limit=1..50`, default `15` |
| `GET` | `/collection/jobs` | List collection jobs | `username`, `status`, `limit=1..200` |
| `GET` | `/collection/status` | Collection/worker/scheduler status | None |
| `GET` | `/monitoring/status` | Alias for collection status | None |

### Reel and Export Endpoints

| Method | Path | Purpose | Parameters |
|---|---|---|---|
| `GET` | `/reels` | Return every stored Reel | None |
| `GET` | `/reels/search` | Paginated, filtered Reel search | Account, date, engagement, text, video/view, sort, page, page-size parameters |
| `GET` | `/reels/export/csv` | Download CSV | `shortcodes` or the same filters as `/reels/search` |
| `GET` | `/reels/{shortcode}` | Return one Reel | Path: `shortcode` |
| `GET` | `/media/thumbnail/{shortcode}` | Proxy one stored thumbnail | Path: `shortcode` |

Search example:

```text
GET /reels/search?accounts=instagram&date_preset=last_30_days&min_likes=100&sort_by=most_likes&page=1&page_size=24
```

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "page_size": 24,
  "total_pages": 1,
  "summary": {
    "total_likes": 0,
    "total_comments": 0,
    "total_views": null,
    "views_available_count": 0
  }
}
```

Supported date presets are `all`, `today`, `yesterday`, `last_7_days`, `last_30_days`, `last_90_days`, `this_month`, `previous_month`, and `custom`. Custom presets accept `start_date` and `end_date` as `YYYY-MM-DD`.

Supported sort values are `newest`, `oldest`, `most_likes`, `least_likes`, `most_comments`, and `most_views`.

### Analytics and Maintenance Endpoints

| Method | Path | Purpose | Parameters |
|---|---|---|---|
| `GET` | `/analytics/overview` | Dashboard totals, trends, top accounts, top Reels | None |
| `GET` | `/analytics/top-reels` | Filtered likes/comments/views rankings and breakdown | `accounts`, date preset/range |
| `GET` | `/maintenance/orphans` | Inspect SQLite and Google Sheets orphan records | None |
| `POST` | `/maintenance/orphans/cleanup` | Remove orphan SQLite Reels and worksheet rows | None |

### Google Sheets Endpoints

| Method | Path | Purpose | Parameters |
|---|---|---|---|
| `GET` | `/integrations/google-sheets/status?check_connection=true` | Configuration and live connection status | `check_connection=true|false` |
| `POST` | `/integrations/google-sheets/sync` | Sync all SQLite Reels | None |
| `POST` | `/integrations/google-sheets/export-filtered` | Sync Reels matching JSON filters | Filter object |
| `POST` | `/integrations/google-sheets/export-selected` | Sync selected Reels | `{"shortcodes":["ABC123"]}` |

Representative sync response:

```json
{
  "status": "success",
  "sync_type": "full_sync",
  "spreadsheet_name": "[Spreadsheet name]",
  "worksheet_name": "Reels",
  "total_processed": 0,
  "inserted": 0,
  "updated": 0,
  "total_sheet_rows": 0,
  "synced_at": "[ISO-8601 UTC timestamp]",
  "message": "Synced 0 Reel(s)..."
}
```

## Database Documentation

SQLite file: `instagram_monitor.db`.

The application initializes tables at startup and uses lightweight schema checks to add newer account columns. Reel publication timestamps are stored as originally collected (Instaloader's `post.date_utc.isoformat()`); date filtering does not rewrite these values.

| Table | Purpose |
|---|---|
| `accounts` | Tracked usernames, active state, collection timestamps/status/error, and last collected counts. |
| `reels` | Shortcode-keyed Reel metadata and engagement metrics. |
| `collection_runs` | Standalone or aggregate scheduler-run summaries. |
| `collection_jobs` | Per-account queued/active/completed collection operations. |
| `integration_logs` | Google Sheets/n8n integration status and messages. |
| `monitoring_meta` | Scheduler and Google Sheets status metadata. |

### `accounts`

- `id`: integer primary key.
- `username`: normalized unique Instagram username.
- `active`: 1 or 0.
- `created_at`, collection timestamps, status, counts, and `last_error`.

### `reels`

- `id`: integer primary key.
- `shortcode`: unique Reel identity and Google Sheets deduplication key.
- `username`: Reel owner username.
- Metadata: URL, caption, publication date, views, likes, comments, video URL, thumbnail URL.
- `first_seen_at`, `last_checked_at`.

### Collection Tables

`collection_jobs` identifies each target username and stores trigger type, status, retries, Reel counts, and timestamps. `collection_runs` stores aggregate run summaries for collection cycles. There are no SQL foreign-key constraints declared; account/Reel/job relationships are maintained by matching normalized usernames in application code.

### Integration and Monitoring Tables

`integration_logs` stores integration events. `monitoring_meta` stores key/value metadata including next scheduled collection and Google Sheets sync status.

## Timezone and Date Handling

The application uses `Asia/Kolkata` as its calendar and display timezone. Collection timestamps remain unchanged in SQLite. For date filtering and analytics, SQLite interprets timestamp values as UTC (including legacy naive UTC values) and applies the IST offset before extracting the calendar date. Thus a Reel at `2026-12-08T18:30:00Z` is on `2026-12-09` in IST.

The frontend parses stored timestamps as UTC when they do not carry an offset, then explicitly formats date and time labels in `Asia/Kolkata`. Google Sheets keeps the original `published_at` value and adds `published_at_ist` as a consistent human-readable IST display value.

## Google Sheets Integration

### Authentication

ReelRadar uses a Google service-account JSON key and the OAuth scope `https://www.googleapis.com/auth/spreadsheets`. The service account must have Editor access to the target Spreadsheet.

### Configuration

- `GOOGLE_SERVICE_ACCOUNT_FILE`: local JSON key path.
- `GOOGLE_SPREADSHEET_ID`: Spreadsheet ID or Spreadsheet URL.
- `GOOGLE_WORKSHEET_NAME`: target tab name, default `Reels`.

### Worksheet Structure

The integration creates the worksheet automatically if missing and maintains these columns:

`username`, `shortcode`, `reel_url`, `caption`, `published_at`, `published_at_ist`, `views`, `likes`, `comments`, `video_url`, `Video Link`, `thumbnail_url`, `first_seen_at`, `last_checked_at`

`published_at` retains the source timestamp, while `published_at_ist` provides a display value in `Asia/Kolkata`. The `Video Link` column is automatically positioned immediately after `video_url`. Existing unrelated worksheet columns are preserved.

### Sync Behavior

- Full sync reads every Reel in SQLite.
- Filtered export applies the same search filters used by `/reels/search`.
- Selected export accepts shortcodes.
- Pandas normalizes and deduplicates input by shortcode.
- Missing integer values are written as blank cells.
- Values beginning with `=`, `+`, or `-` are prefixed with `'` to reduce spreadsheet formula injection risk.

### Duplicate Prevention and Updates

The worksheet's `shortcode` column is read to map existing Reel rows. Existing shortcodes update their Reel columns; unseen shortcodes add rows. ReelRadar does not overwrite unrelated columns outside the recognized Reel column set.

### Video Links

For rows with a stored video URL, `Video Link` contains a formula such as:

```text
=HYPERLINK(I2,"Open Video")
```

The exact cell depends on worksheet header position and row. Sync repairs missing or incorrect formula cells.

### Error Handling

The API maps configuration, permission, quota, API, and connection failures to clear HTTP statuses: 400 for configuration/value errors, 403 for permissions, 429 for quota/rate limits, 502 for sync/API failures, and 500 for unexpected failures. Operations are also logged in `integration_logs`.

## Security and Limitations

- Keep `.env`, `service-account.json`, API keys, webhook secrets, and private tokens outside Git.
- The project `.gitignore` excludes `.env`, `service-account.json`, and `venv/`.
- `CORS_ORIGINS` can add local or deployed frontend origins.
- ReelRadar does not implement user authentication or role-based access control; it is currently a local/operator application.
- Only public Instagram Reel data is intended to be collected.
- Private profiles, login-gated profiles, checkpoint responses, and unauthenticated access restrictions are reported, not bypassed.
- Instaloader may encounter Instagram rate limits or temporary blocking. Collection records explicit access-restricted/failed states.
- ReelRadar updates metric values but cannot guarantee real-time Instagram accuracy.
- Missing view counts remain missing/blank; they are not treated as zero.
- Google Sheets requires API access, valid credentials, and Editor permission.
- SQLite is local and should be backed up before destructive database operations.
- Account and Reel deletion is permanent within SQLite and matching worksheet rows.
- Public Instagram behavior and CDN URLs can change independently of ReelRadar.
- `send_to_n8n.py` is not authenticated to the main application as an API endpoint and should be considered a standalone utility.

## Testing and Troubleshooting

### Available Verification

Run the focused timezone/filter tests with the standard-library `unittest` runner:

```powershell
python -m unittest test_timezone
```

Two additional standalone diagnostic scripts are included:

```powershell
python test_database.py
python test_collector.py
```

`test_database.py` removes a single hard-coded test username from SQLite. `test_collector.py` performs a live Instaloader collection for a hard-coded username and may fail due to Instagram access/rate limits.

### Frontend Build Check

```powershell
cd frontend
npm run build
```

This was the current verified frontend build command.

### Backend Health Checks

```powershell
curl http://127.0.0.1:8000/
curl http://127.0.0.1:8000/health
curl "http://127.0.0.1:8000/integrations/google-sheets/status?check_connection=true"
```

### Common Problems

| Problem | Solution |
|---|---|
| Frontend cannot reach backend | Confirm Uvicorn is running on port 8000 and `VITE_API_BASE_URL` matches it. |
| PowerShell activation is blocked | Run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`, then activate again. |
| Backend module or dependency missing | Activate `venv` and rerun the backend `pip install` command. |
| No Reels collected | Verify the account is public and retry after any Instagram cooldown/rate limit. |
| Private account status | ReelRadar does not bypass private-profile restrictions. |
| Google Sheets is unconfigured | Set all three environment variables and ensure the JSON file exists. |
| Permission denied by Google | Share the Spreadsheet with the service account's `client_email` as Editor. |
| Spreadsheet not found | Verify `GOOGLE_SPREADSHEET_ID` and the service account's access. |
| Worksheet missing shortcode header | Add a `shortcode` header or recreate the configured worksheet through the integration. |
| Frontend build chunk warning | The build is successful; the warning reports a large generated bundle and is not an npm build failure. |
| Duplicate scheduler | Stop one process. The scheduler lock prevents concurrent instances but one embedded scheduler plus one standalone scheduler may be redundant. |

## Future Enhancements

These are proposed improvements, not implemented features:

- Add pytest unit/integration/API test coverage.
- Add authentication and role-based access for the dashboard and API.
- Create an audit-friendly migration system for SQLite schema evolution.
- Add automatic Google Sheets synchronization after collection.
- Add configurable collection schedules instead of a fixed 30-minute interval.
- Add notification channels for collection failures.
- Add cloud database and deployment support.
- Add Docker or Docker Compose setup.
- Add trend forecasting and historical engagement snapshots.
- Add export scheduling and scheduled reports.
- Add a formal n8n integration route based on the existing standalone script.
- Add stronger secret validation and an administrative configuration screen.

