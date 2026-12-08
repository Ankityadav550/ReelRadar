import type {
  AccountItem,
  CollectionJobItem,
  DatePreset,
  DeleteAccountResponse,
  DetailedAnalyticsResponse,
  GoogleSheetsStatusResponse,
  GoogleSheetsSyncResponse,
  MonitoringStatusResponse,
  OrphansCleanupResponse,
  OrphansInspectResponse,
  OverviewAnalyticsResponse,
  ReelItem,
  ReelSearchParams,
  ReelSearchResponse,
} from "../types";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
  } catch (networkErr) {
    const msg =
      networkErr instanceof Error ? networkErr.message : "Network request failed";
    throw new ApiError(
      `Cannot reach backend (${url}): ${msg}. Ensure FastAPI is running on port 8000.`,
      0
    );
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const rawText = await response.text();
      if (rawText) {
        try {
          const data = JSON.parse(rawText);
          if (data?.detail) {
            detail =
              typeof data.detail === "string"
                ? data.detail
                : JSON.stringify(data.detail);
          } else if (data?.message) {
            detail = data.message;
          } else {
            detail = rawText;
          }
        } catch {
          detail = rawText.slice(0, 300);
        }
      }
    } catch {
      // ignore body read error
    }
    throw new ApiError(detail, response.status);
  }

  return response.json() as Promise<T>;
}

export function buildSearchQueryString(params: Partial<ReelSearchParams>): string {
  const query = new URLSearchParams();
  if (params.accounts && params.accounts.length > 0) {
    query.set("accounts", params.accounts.join(","));
  }
  if (params.date_preset) query.set("date_preset", params.date_preset);
  if (params.date_preset === "custom" || params.start_date) {
    if (params.start_date) query.set("start_date", params.start_date);
  }
  if (params.date_preset === "custom" || params.end_date) {
    if (params.end_date) query.set("end_date", params.end_date);
  }
  if (params.min_likes !== undefined && params.min_likes !== "") {
    query.set("min_likes", params.min_likes);
  }
  if (params.max_likes !== undefined && params.max_likes !== "") {
    query.set("max_likes", params.max_likes);
  }
  if (params.min_comments !== undefined && params.min_comments !== "") {
    query.set("min_comments", params.min_comments);
  }
  if (params.max_comments !== undefined && params.max_comments !== "") {
    query.set("max_comments", params.max_comments);
  }
  if (params.min_views !== undefined && params.min_views !== "") {
    query.set("min_views", params.min_views);
  }
  if (params.max_views !== undefined && params.max_views !== "") {
    query.set("max_views", params.max_views);
  }
  if (params.q && params.q.trim()) query.set("q", params.q.trim());
  if (params.has_video) query.set("has_video", "true");
  if (params.has_views) query.set("has_views", "true");
  if (params.sort_by) query.set("sort_by", params.sort_by);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));
  return query.toString();
}

export function getReelThumbnailUrl(shortcode: string): string {
  return `${API_BASE_URL}/media/thumbnail/${encodeURIComponent(shortcode)}`;
}

export const api = {
  getHealth: () => request<{ status: string }>("/health"),

  getMonitoringStatus: () => request<MonitoringStatusResponse>("/collection/status"),

  getCollectionJobs: (username?: string) =>
    request<CollectionJobItem[]>(
      username
        ? `/collection/jobs?username=${encodeURIComponent(username)}`
        : "/collection/jobs"
    ),

  getAccounts: () => request<AccountItem[]>("/accounts"),

  addAccount: (username: string) =>
    request<{
      status: string;
      username: string;
      collection_queued: boolean;
      job: CollectionJobItem | null;
      message: string;
    }>("/accounts/add", {
      method: "POST",
      body: JSON.stringify({ username }),
    }),

  updateAccount: (username: string, active: boolean) =>
    request<AccountItem>(`/accounts/${encodeURIComponent(username)}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }),

  deleteAccount: (username: string, deleteReels = true) =>
    request<DeleteAccountResponse>(
      `/accounts/${encodeURIComponent(username)}?delete_reels=${deleteReels ? "true" : "false"}`,
      { method: "DELETE" }
    ),

  inspectOrphans: () =>
    request<OrphansInspectResponse>("/maintenance/orphans"),

  cleanupOrphans: () =>
    request<OrphansCleanupResponse>("/maintenance/orphans/cleanup", {
      method: "POST",
    }),

  collectAccount: (username: string, limit = 15) =>
    request<{
      status: string;
      queued: boolean;
      username: string;
      job: CollectionJobItem | null;
      message: string;
      account: AccountItem | null;
    }>(`/accounts/${encodeURIComponent(username)}/collect?limit=${limit}`, {
      method: "POST",
    }),

  collectAll: (limit = 15) =>
    request<{
      status: string;
      queued_count: number;
      skipped_count: number;
      queued_accounts: string[];
      skipped_accounts: string[];
      jobs: CollectionJobItem[];
      message: string;
    }>(`/accounts/collect-all?limit=${limit}`, { method: "POST" }),

  getReels: () => request<ReelItem[]>("/reels"),

  searchReels: (params: Partial<ReelSearchParams>) => {
    const qs = buildSearchQueryString(params);
    return request<ReelSearchResponse>(`/reels/search?${qs}`);
  },

  getCsvExportUrl: (options: {
    shortcodes?: string[];
    filters?: Partial<ReelSearchParams>;
  }) => {
    if (options.shortcodes && options.shortcodes.length > 0) {
      const q = new URLSearchParams();
      q.set("shortcodes", options.shortcodes.join(","));
      return `${API_BASE_URL}/reels/export/csv?${q.toString()}`;
    }
    const qs = buildSearchQueryString(options.filters || {});
    return `${API_BASE_URL}/reels/export/csv?${qs}`;
  },

  getOverviewAnalytics: () =>
    request<OverviewAnalyticsResponse>("/analytics/overview"),

  getDetailedAnalytics: (params: {
    accounts?: string[];
    date_preset?: DatePreset;
    start_date?: string;
    end_date?: string;
  }) => {
    const q = new URLSearchParams();
    if (params.accounts && params.accounts.length > 0) {
      q.set("accounts", params.accounts.join(","));
    }
    if (params.date_preset) q.set("date_preset", params.date_preset);
    if (params.start_date) q.set("start_date", params.start_date);
    if (params.end_date) q.set("end_date", params.end_date);
    return request<DetailedAnalyticsResponse>(`/analytics/top-reels?${q.toString()}`);
  },

  getGoogleSheetsStatus: (checkConnection = true) =>
    request<GoogleSheetsStatusResponse>(
      `/integrations/google-sheets/status?check_connection=${checkConnection ? "true" : "false"}`
    ),

  syncAllToGoogleSheets: () =>
    request<GoogleSheetsSyncResponse>("/integrations/google-sheets/sync", {
      method: "POST",
    }),

  exportFilteredToGoogleSheets: (filters: Partial<ReelSearchParams>) => {
    const parseIntOrNull = (val?: string) =>
      val !== undefined && val !== "" && !Number.isNaN(Number(val))
        ? Number(val)
        : null;

    const payload = {
      accounts: filters.accounts && filters.accounts.length > 0 ? filters.accounts : null,
      date_preset: filters.date_preset || "all",
      start_date: filters.start_date || null,
      end_date: filters.end_date || null,
      min_likes: parseIntOrNull(filters.min_likes),
      max_likes: parseIntOrNull(filters.max_likes),
      min_comments: parseIntOrNull(filters.min_comments),
      max_comments: parseIntOrNull(filters.max_comments),
      min_views: parseIntOrNull(filters.min_views),
      max_views: parseIntOrNull(filters.max_views),
      q: filters.q?.trim() || null,
      has_video: Boolean(filters.has_video),
      has_views: Boolean(filters.has_views),
      sort_by: filters.sort_by || "newest",
    };

    return request<GoogleSheetsSyncResponse>(
      "/integrations/google-sheets/export-filtered",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  exportSelectedToGoogleSheets: (shortcodes: string[]) =>
    request<GoogleSheetsSyncResponse>(
      "/integrations/google-sheets/export-selected",
      {
        method: "POST",
        body: JSON.stringify({ shortcodes }),
      }
    ),
};
