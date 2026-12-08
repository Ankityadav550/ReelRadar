import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Table2,
  UploadCloud,
} from "lucide-react";
import type {
  GoogleSheetsStatusResponse,
  NavPage,
  ReelItem,
  ReelSearchParams,
} from "../types";
import { api } from "../services/api";
import {
  cn,
  formatCompactNumber,
  formatDateTime,
  formatNumber,
  formatShortDate,
} from "../lib/utils";

interface IntegrationsPageProps {
  selectedShortcodes: string[];
  activeFilters: ReelSearchParams;
  onToggleSelect: (shortcode: string) => void;
  onSelectMany: (shortcodes: string[]) => void;
  onClearSelection: () => void;
  onSyncAllToSheets: () => Promise<void>;
  onExportFilteredToSheets: (filters: ReelSearchParams) => Promise<void>;
  onExportSelectedToSheets: (shortcodes: string[]) => Promise<void>;
  onNavigate: (page: NavPage) => void;
}

export function IntegrationsPage({
  selectedShortcodes,
  activeFilters,
  onToggleSelect,
  onSelectMany,
  onClearSelection,
  onSyncAllToSheets,
  onExportFilteredToSheets,
  onExportSelectedToSheets,
  onNavigate,
}: IntegrationsPageProps) {
  const [status, setStatus] = useState<GoogleSheetsStatusResponse | null>(null);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingAll, setSyncingAll] = useState(false);
  const [exportingFiltered, setExportingFiltered] = useState(false);
  const [exportingSelected, setExportingSelected] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sheetsRes, reelsRes] = await Promise.all([
        api.getGoogleSheetsStatus(true),
        api.searchReels({ sort_by: "newest", page: 1, page_size: 40 }),
      ]);
      setStatus(sheetsRes);
      setReels(reelsRes.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      await onSyncAllToSheets();
      const updated = await api.getGoogleSheetsStatus(true);
      setStatus(updated);
    } finally {
      setSyncingAll(false);
    }
  };

  const handleExportFiltered = async () => {
    setExportingFiltered(true);
    try {
      await onExportFilteredToSheets(activeFilters);
      const updated = await api.getGoogleSheetsStatus(true);
      setStatus(updated);
    } finally {
      setExportingFiltered(false);
    }
  };

  const handleExportSelected = async () => {
    if (selectedShortcodes.length === 0) return;
    setExportingSelected(true);
    try {
      await onExportSelectedToSheets(selectedShortcodes);
      const updated = await api.getGoogleSheetsStatus(true);
      setStatus(updated);
    } finally {
      setExportingSelected(false);
    }
  };

  const allCsvUrl = api.getCsvExportUrl({ filters: { sort_by: "newest" } });
  const filteredCsvUrl = api.getCsvExportUrl({ filters: activeFilters });
  const selectedCsvUrl = api.getCsvExportUrl({ shortcodes: selectedShortcodes });

  const hasCustomFilter =
    activeFilters.accounts.length > 0 ||
    activeFilters.date_preset !== "all" ||
    Boolean(activeFilters.q) ||
    Boolean(activeFilters.min_likes) ||
    Boolean(activeFilters.max_likes) ||
    Boolean(activeFilters.min_comments) ||
    Boolean(activeFilters.max_comments) ||
    Boolean(activeFilters.min_views) ||
    Boolean(activeFilters.max_views) ||
    activeFilters.has_video ||
    activeFilters.has_views;

  return (
    <div className="space-y-6">
      {/* Top Google Sheets Status & Sync Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Connection Status Card */}
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600/30 to-teal-600/30 border border-emerald-500/30">
                <FileSpreadsheet className="h-5 w-5 text-emerald-300" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Google Sheets Direct Integration
                </h2>
                <p className="text-xs text-slate-400">
                  Python (gspread + google-auth + pandas) → Google Sheets API
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadData}
              className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Refresh Google Sheets connection status"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="mt-5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Connection Status</span>
              {status?.connected ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Connected
                </span>
              ) : status?.configured ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
                  <AlertTriangle className="h-4 w-4" />
                  Connection Error
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Not Configured
                </span>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Spreadsheet Name</span>
              <span className="font-medium text-white truncate max-w-[240px]">
                {status?.spreadsheet_name || "—"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Worksheet Tab</span>
              <span className="inline-flex items-center gap-1.5 font-mono-num text-emerald-300">
                <Table2 className="h-3.5 w-3.5" />
                {status?.worksheet_name || "Reels"}
              </span>
            </div>

            {status?.service_account_email && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
                <span className="text-slate-400 shrink-0">Service Account</span>
                <span
                  className="font-mono-num text-[11px] text-slate-200 truncate"
                  title={status.service_account_email}
                >
                  {status.service_account_email}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Last Successful Sync</span>
              <span className="text-slate-200">
                {status?.last_successful_sync_at
                  ? formatDateTime(status.last_successful_sync_at)
                  : "Never synced"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Total Records Synced</span>
              <span className="font-bold text-white tabular-nums">
                {formatNumber(status?.total_records_synced ?? 0)}
              </span>
            </div>
          </div>

          {status?.error && (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 leading-relaxed">
              {status.error}
            </div>
          )}
        </div>

        {/* Sync & Export Actions Card */}
        <div className="glass-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
                <UploadCloud className="h-5 w-5 text-violet-300" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Sync &amp; Export Controls
                </h2>
                <p className="text-xs text-slate-400">
                  Deduplicated upsert keyed by <code className="text-violet-300">shortcode</code> — SQLite remains primary
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
                <span className="text-slate-400">Selected Reels</span>
                <p className="mt-1 text-lg font-bold text-white tabular-nums">
                  {selectedShortcodes.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Custom Search Filters</span>
                  <button
                    type="button"
                    onClick={() => onNavigate("search")}
                    className="text-[11px] text-violet-400 hover:text-violet-300"
                  >
                    Edit filters
                  </button>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-200">
                  {hasCustomFilter ? "Active filter criteria set" : "All collected Reels"}
                </p>
              </div>
            </div>

            {/* Direct Google Sheets Buttons */}
            <div className="mt-5 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Google Sheets Sync
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={syncingAll}
                  onClick={handleSyncAll}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/20 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                >
                  {syncingAll ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  Sync All Reels
                </button>

                <button
                  type="button"
                  disabled={exportingFiltered}
                  onClick={handleExportFiltered}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {exportingFiltered ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Filter className="h-4 w-4" />
                  )}
                  Export Filtered Reels
                </button>

                <button
                  type="button"
                  disabled={selectedShortcodes.length === 0 || exportingSelected}
                  onClick={handleExportSelected}
                  className="inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-600/25 px-4 py-2.5 text-xs font-semibold text-violet-100 hover:bg-violet-600/40 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {exportingSelected ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Export Selected Reels ({selectedShortcodes.length})
                </button>
              </div>
            </div>
          </div>

          {/* CSV Downloads */}
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              CSV File Downloads
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={allCsvUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" />
                Download All CSV
              </a>
              <a
                href={filteredCsvUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 text-blue-400" />
                Download Filtered CSV
              </a>
              {selectedShortcodes.length > 0 && (
                <a
                  href={selectedCsvUrl}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5 text-violet-400" />
                  Download Selected ({selectedShortcodes.length})
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Reel Picker */}
      <div className="glass-card rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Select Reels to Export
            </h3>
            <p className="text-xs text-slate-400">
              Showing latest {reels.length} Reels from SQLite (use Custom Search for date &amp; engagement filters)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectMany(reels.slice(0, 10).map((r) => r.shortcode))}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              Select Top 10
            </button>
            {selectedShortcodes.length > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Clear ({selectedShortcodes.length})
              </button>
            )}
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-900 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="w-10 px-3 py-2.5">Pick</th>
                <th className="px-3 py-2.5">Account</th>
                <th className="px-3 py-2.5">Shortcode</th>
                <th className="px-3 py-2.5">Published</th>
                <th className="px-3 py-2.5">Likes</th>
                <th className="px-3 py-2.5">Comments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {reels.map((r) => {
                const checked = selectedShortcodes.includes(r.shortcode);
                return (
                  <tr
                    key={r.shortcode}
                    onClick={() => onToggleSelect(r.shortcode)}
                    className={cn(
                      "cursor-pointer hover:bg-slate-900/60",
                      checked && "bg-emerald-950/25"
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          "flex h-4 w-4 items-center justify-center rounded border",
                          checked
                            ? "border-emerald-500 bg-emerald-600 text-white"
                            : "border-slate-600"
                        )}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-white">
                      @{r.username}
                    </td>
                    <td className="px-3 py-2.5 font-mono-num text-slate-300">
                      {r.shortcode}
                    </td>
                    <td className="px-3 py-2.5 text-slate-400">
                      {formatShortDate(r.published_at)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-rose-300">
                      {formatCompactNumber(r.likes)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-blue-300">
                      {formatCompactNumber(r.comments)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Google Sheets Sync Logs */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white">
          Google Sheets Sync History
        </h3>
        <p className="text-xs text-slate-400 mb-3">
          Recorded backend sync operations (credentials are never logged)
        </p>

        {!status?.recent_logs || status.recent_logs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No Google Sheets sync operations recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {status.recent_logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2.5">
                  {log.status === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                  )}
                  <div>
                    <span className="font-semibold text-white capitalize">
                      {(log.shortcode || "sync").replace("_", " ")}
                    </span>
                    <p className="text-[11px] text-slate-400">
                      {log.message || log.status}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
