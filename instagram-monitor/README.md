# ReelRadar — Instagram Reel Intelligence Dashboard

ReelRadar is a full-stack dashboard built on top of your existing Python + FastAPI + SQLite + Instaloader + APScheduler system, with direct Python-to-Google-Sheets synchronization powered by `gspread`, `google-auth`, and `pandas`.

## Architecture

- **Backend (`C:\Users\ydvan\Desktop\instagram-monitor`)**:
  - `main.py` — FastAPI server with backward-compatible endpoints plus Custom Search, Analytics, Account Management, CSV Export, Monitoring Status, and direct Google Sheets sync/export endpoints.
  - `database.py` — SQLite operations (`instagram_monitor.db`) as the primary database, with parameterized search and integration logging.
  - `google_sheets.py` — Direct Google Sheets integration (`connect_to_google_sheets`, `create_worksheet_if_missing`, `sync_reels_to_google_sheets`, `export_filtered_reels`, `export_selected_reels`) using `pandas` and `gspread` batch updates keyed by `shortcode`.
  - `collector.py` — Instaloader public Reel collector with structured private-profile and rate-limit error reporting.
  - `scheduler.py` — APScheduler 30-minute automatic monitoring loop logging run status to SQLite.
- **Frontend (`frontend/`)**:
  - React + TypeScript + Vite + Tailwind CSS + Recharts + Lucide React.
  - Pages: **Overview**, **Instagram Accounts**, **Reel Library**, **Custom Search**, **Analytics**, **Export & Integrations**, and **Settings**.

---

## Google Cloud Service Account Setup (for Google Sheets)

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Enable the **Google Sheets API**:
   - Navigate to **APIs & Services → Library**, search for **Google Sheets API**, and click **Enable**.
3. Create a **Service Account**:
   - Navigate to **APIs & Services → Credentials → Create Credentials → Service account**.
   - Give it a name (e.g., `reelradar-sheets-sync`) and click **Done**.
4. Generate a JSON key:
   - Click on the newly created service account → **Keys** tab → **Add Key → Create new key → JSON**.
   - Save the downloaded file inside `C:\Users\ydvan\Desktop\instagram-monitor\service-account.json` (never commit this file or put it inside `frontend/`).
5. Create or open your target Google Spreadsheet:
   - Copy its **Spreadsheet ID** from the URL:
     `https://docs.google.com/spreadsheets/d/<GOOGLE_SPREADSHEET_ID>/edit`
   - Click **Share** on the Google Spreadsheet and share it with the service account's `client_email` (found inside `service-account.json`, e.g. `reelradar-sheets-sync@your-project.iam.gserviceaccount.com`) with **Editor** access.
6. ReelRadar automatically creates the `Reels` worksheet tab (or uses your configured `GOOGLE_WORKSHEET_NAME`) with these columns and upserts rows using `shortcode` as the unique key:
   `username`, `shortcode`, `reel_url`, `caption`, `published_at`, `views`, `likes`, `comments`, `video_url`, `thumbnail_url`, `first_seen_at`, `last_checked_at`

---

## Setup & Running (Windows PowerShell)

### 1. Install Backend Dependencies

Open PowerShell in `C:\Users\ydvan\Desktop\instagram-monitor`:

```powershell
.\venv\Scripts\Activate.ps1
pip install gspread google-auth pandas
```

### 2. Configure Backend `.env`

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Edit `.env` with your Google Sheets settings:

```env
GOOGLE_SERVICE_ACCOUNT_FILE=service-account.json
GOOGLE_SPREADSHEET_ID=your_google_spreadsheet_id_here
GOOGLE_WORKSHEET_NAME=Reels
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### 3. Start the FastAPI Backend

```powershell
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Verify the API is running:
- Health check: `http://127.0.0.1:8000/health`
- Google Sheets status: `http://127.0.0.1:8000/integrations/google-sheets/status`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### 4. (Optional) Start the 30-Minute Automatic Scheduler

In a second PowerShell terminal in `C:\Users\ydvan\Desktop\instagram-monitor`:

```powershell
.\venv\Scripts\Activate.ps1
python scheduler.py
```

### 5. Start the ReelRadar Frontend

Open PowerShell in `C:\Users\ydvan\Desktop\instagram-monitor\frontend`:

```powershell
npm install
npm run dev
```

Open your browser to:

`http://127.0.0.1:5173`

To customize the backend URL for the frontend, edit `frontend\.env` (`VITE_API_BASE_URL=http://127.0.0.1:8000`).

---

## Important Notes

- **SQLite is the primary database**: Google Sheets acts as a synchronized copy keyed by `shortcode`. Re-syncing updates existing rows and inserts new ones without duplicating records or overwriting unrelated spreadsheet tabs/columns.
- **Public profiles only**: Instagram private profiles cannot be accessed without authorization. Access restrictions or rate limits are surfaced clearly on the Instagram Accounts page.
- **Missing view counts**: When Instagram does not provide `views` for a Reel, ReelRadar displays `Unavailable` / `N/A` and leaves the `views` cell blank in Google Sheets instead of treating missing values as `0`.
