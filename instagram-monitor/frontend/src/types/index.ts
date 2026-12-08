export type NavPage =
  | "overview"
  | "accounts"
  | "library"
  | "search"
  | "analytics"
  | "integrations"
  | "settings";

export interface CollectionJobItem {
  id: number;
  username: string;
  trigger_type: string;
  status: string;
  status_label: string;
  reels_collected: number;
  new_reels_count: number;
  error_message: string | null;
  attempts: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface AccountItem {
  id: number;
  username: string;
  active: boolean;
  created_at: string | null;
  last_collected_at: string | null;
  last_successful_collection_at: string | null;
  last_collection_status: string | null;
  collection_status_label: string;
  last_collected_count: number;
  last_new_reels_count: number;
  last_error: string | null;
  active_job: CollectionJobItem | null;
  reel_count: number;
  latest_reel_at: string | null;
  latest_checked_at: string | null;
  total_likes: number;
  total_comments: number;
  total_views: number | null;
  views_available_count: number;
  profile_url: string;
}

export interface ReelItem {
  id: number;
  shortcode: string;
  username: string;
  reel_url: string | null;
  caption: string | null;
  published_at: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  video_url: string | null;
  thumbnail_url: string | null;
  first_seen_at: string | null;
  last_checked_at: string | null;
}

export type DatePreset =
  | "all"
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "last_90_days"
  | "this_month"
  | "previous_month"
  | "custom";

export type SortOption =
  | "newest"
  | "oldest"
  | "most_likes"
  | "least_likes"
  | "most_comments"
  | "most_views";

export interface ReelSearchParams {
  accounts: string[];
  date_preset: DatePreset;
  start_date: string;
  end_date: string;
  min_likes: string;
  max_likes: string;
  min_comments: string;
  max_comments: string;
  min_views: string;
  max_views: string;
  q: string;
  has_video: boolean;
  has_views: boolean;
  sort_by: SortOption;
  page: number;
  page_size: number;
}

export interface ReelSearchResponse {
  items: ReelItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: {
    total_likes: number;
    total_comments: number;
    total_views: number | null;
    views_available_count: number;
  };
}

export interface OverviewAnalyticsResponse {
  summary: {
    total_accounts: number;
    active_accounts: number;
    total_reels: number;
    reels_collected_today: number;
    total_likes: number;
    total_comments: number;
    total_views: number | null;
    views_available_count: number;
    avg_likes: number;
    avg_comments: number;
  };
  reels_over_time: Array<{
    date: string;
    reels_count: number;
    likes: number;
    comments: number;
    views: number | null;
  }>;
  collected_over_time: Array<{
    date: string;
    collected_count: number;
  }>;
  top_accounts: Array<{
    username: string;
    reel_count: number;
    total_likes: number;
    total_comments: number;
    total_views: number | null;
    views_available_count: number;
    avg_likes: number;
  }>;
  top_reels: ReelItem[];
}

export interface DetailedAnalyticsResponse {
  top_by_likes: ReelItem[];
  top_by_comments: ReelItem[];
  top_by_views: ReelItem[];
  account_breakdown: Array<{
    username: string;
    reel_count: number;
    total_likes: number;
    total_comments: number;
    avg_likes: number;
    avg_comments: number;
    total_views: number | null;
    views_available_count: number;
  }>;
  daily_trends: Array<{
    date: string;
    reels_count: number;
    likes: number;
    comments: number;
    views: number | null;
  }>;
  weekly_trends: Array<{
    week: string;
    week_start: string;
    reels_count: number;
    likes: number;
    comments: number;
    views: number | null;
  }>;
}

export interface CollectionRunItem {
  id: number;
  trigger_type: string;
  target_username: string | null;
  status: string;
  reels_saved: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface MonitoringStatusResponse {
  api_status: string;
  worker_running?: boolean;
  scheduler_active?: boolean;
  scheduler_interval_minutes: number;
  collection_in_progress: boolean;
  active_jobs_count?: number;
  queued_jobs_count?: number;
  collecting_jobs_count?: number;
  active_jobs?: CollectionJobItem[];
  recent_jobs?: CollectionJobItem[];
  running_tasks: CollectionRunItem[];
  last_successful_collection_at: string | null;
  last_run: CollectionRunItem | null;
  next_scheduled_collection_at: string | null;
  scheduler_heartbeat_at: string | null;
  account_errors: Array<{
    username: string;
    last_collected_at: string | null;
    last_collection_status: string | null;
    last_error: string;
  }>;
  recent_runs: CollectionRunItem[];
}

export interface IntegrationLogItem {
  id: number;
  integration: string;
  shortcode: string | null;
  username: string | null;
  status: string;
  http_status: number | null;
  message: string | null;
  created_at: string;
}

export interface GoogleSheetsStatusResponse {
  configured: boolean;
  connected: boolean;
  has_service_account_file: boolean;
  service_account_file_exists: boolean;
  service_account_email?: string | null;
  has_spreadsheet_id: boolean;
  spreadsheet_name: string | null;
  worksheet_name: string;
  worksheet_exists: boolean | null;
  sheet_record_count: number | null;
  last_successful_sync_at: string | null;
  total_records_synced: number;
  last_batch_synced_count: number;
  error: string | null;
  recent_logs: IntegrationLogItem[];
}

export interface GoogleSheetsSyncResponse {
  status: string;
  sync_type: string;
  spreadsheet_name: string | null;
  worksheet_name: string;
  total_processed: number;
  inserted: number;
  updated: number;
  total_sheet_rows: number;
  synced_at: string;
  message: string;
}

export interface DeleteAccountResponse {
  status: string;
  deleted: boolean;
  username: string;
  deleted_reels: number;
  deleted_jobs: number;
  deleted_sheet_rows: number;
  deleted_sheet_shortcodes: string[];
  sheets_configured: boolean;
  message: string;
}

export interface OrphansInspectResponse {
  sqlite_orphan_count: number;
  sqlite_orphans: ReelItem[];
  google_sheets: {
    configured: boolean;
    connected: boolean;
    spreadsheet_name?: string | null;
    worksheet_name: string;
    total_sheet_rows?: number;
    orphan_rows: Array<{
      row_number: number;
      username: string;
      shortcode: string;
    }>;
    error: string | null;
  };
}

export interface OrphansCleanupResponse {
  status: string;
  sqlite_deleted_reels: number;
  sqlite_deleted_shortcodes: string[];
  sqlite_orphan_usernames: string[];
  sheets_deleted_rows: number;
  sheets_deleted_shortcodes: string[];
  sheets_configured: boolean;
  message: string;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
}
