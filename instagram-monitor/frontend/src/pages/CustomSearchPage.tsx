import { useEffect, useState } from "react";
import {
  Calendar,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Users,
} from "lucide-react";
import type {
  AccountItem,
  DatePreset,
  ReelItem,
  ReelSearchParams,
  ReelSearchResponse,
  SortOption,
} from "../types";
import { api } from "../services/api";
import { cn, formatCompactNumber, formatNumber } from "../lib/utils";
import { ReelCard } from "../components/reels/ReelCard";

interface CustomSearchPageProps {
  accounts: AccountItem[];
  selectedShortcodes: string[];
  onToggleSelect: (shortcode: string) => void;
  onSelectMany: (shortcodes: string[]) => void;
  onClearSelection: () => void;
  onOpenReel: (reel: ReelItem) => void;
  onOpenAddAccount: () => void;
  onExportSelectedToSheets: (shortcodes: string[]) => Promise<void>;
  onExportFilteredToSheets: (filters: ReelSearchParams) => Promise<void>;
  onAppliedFiltersChange: (filters: ReelSearchParams) => void;
  externalAccountFilter: string[] | null;
  externalQueryFilter: string | null;
  onConsumeExternalFilters: () => void;
}

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "last_90_days", label: "Last 90 days" },
  { value: "this_month", label: "This month" },
  { value: "previous_month", label: "Previous month" },
  { value: "custom", label: "Custom range" },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "most_likes", label: "Most likes" },
  { value: "least_likes", label: "Least likes" },
  { value: "most_comments", label: "Most comments" },
  { value: "most_views", label: "Most views" },
];

const DEFAULT_FILTERS: ReelSearchParams = {
  accounts: [],
  date_preset: "all",
  start_date: "",
  end_date: "",
  min_likes: "",
  max_likes: "",
  min_comments: "",
  max_comments: "",
  min_views: "",
  max_views: "",
  q: "",
  has_video: false,
  has_views: false,
  sort_by: "newest",
  page: 1,
  page_size: 24,
};

export function CustomSearchPage({
  accounts,
  selectedShortcodes,
  onToggleSelect,
  onSelectMany,
  onClearSelection,
  onOpenReel,
  onOpenAddAccount,
  onExportSelectedToSheets,
  onExportFilteredToSheets,
  onAppliedFiltersChange,
  externalAccountFilter,
  externalQueryFilter,
  onConsumeExternalFilters,
}: CustomSearchPageProps) {
  const [draft, setDraft] = useState<ReelSearchParams>(DEFAULT_FILTERS);
  const [applied, setApplied] = useState<ReelSearchParams>(DEFAULT_FILTERS);
  const [results, setResults] = useState<ReelSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [exportingSelected, setExportingSelected] = useState(false);
  const [exportingFiltered, setExportingFiltered] = useState(false);

  const runSearch = async (params: ReelSearchParams) => {
    onAppliedFiltersChange(params);
    setLoading(true);
    setError(null);
    try {
      const data = await api.searchReels(params);
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to search Reels.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (externalAccountFilter !== null || externalQueryFilter !== null) {
      const next: ReelSearchParams = {
        ...DEFAULT_FILTERS,
        accounts: externalAccountFilter ?? [],
        q: externalQueryFilter ?? "",
      };
      setDraft(next);
      setApplied(next);
      onConsumeExternalFilters();
      runSearch(next);
      return;
    }
    runSearch(applied);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAccountFilter, externalQueryFilter]);

  const handleToggleAccount = (username: string) => {
    setDraft((prev) => {
      const exists = prev.accounts.includes(username);
      const nextAccounts = exists
        ? prev.accounts.filter((u) => u !== username)
        : [...prev.accounts, username];
      return { ...prev, accounts: nextAccounts };
    });
  };

  const handleApplyFilters = () => {
    const next = { ...draft, page: 1 };
    setApplied(next);
    runSearch(next);
  };

  const handleResetFilters = () => {
    setDraft(DEFAULT_FILTERS);
    setApplied(DEFAULT_FILTERS);
    runSearch(DEFAULT_FILTERS);
  };

  const handlePageChange = (nextPage: number) => {
    const next = { ...applied, page: nextPage };
    setApplied(next);
    runSearch(next);
  };

  const handleSortChange = (sort_by: SortOption) => {
    setDraft((prev) => ({ ...prev, sort_by }));
    const next = { ...applied, sort_by, page: 1 };
    setApplied(next);
    runSearch(next);
  };

  const currentItems = results?.items || [];
  const allCurrentSelected =
    currentItems.length > 0 &&
    currentItems.every((r) => selectedShortcodes.includes(r.shortcode));

  const toggleSelectAllOnPage = () => {
    if (allCurrentSelected) {
      const pageSet = new Set(currentItems.map((r) => r.shortcode));
      onSelectMany(selectedShortcodes.filter((c) => !pageSet.has(c)));
    } else {
      const merged = Array.from(
        new Set([...selectedShortcodes, ...currentItems.map((r) => r.shortcode)])
      );
      onSelectMany(merged);
    }
  };

  const handleExportSelectedSheets = async () => {
    if (selectedShortcodes.length === 0) return;
    setExportingSelected(true);
    try {
      await onExportSelectedToSheets(selectedShortcodes);
    } finally {
      setExportingSelected(false);
    }
  };

  const handleExportFilteredSheets = async () => {
    setExportingFiltered(true);
    try {
      await onExportFilteredToSheets(applied);
    } finally {
      setExportingFiltered(false);
    }
  };

  const filteredCsvUrl = api.getCsvExportUrl({ filters: applied });
  const selectedCsvUrl = api.getCsvExportUrl({ shortcodes: selectedShortcodes });

  const hasUnsavedChanges = JSON.stringify({ ...draft, page: 1 }) !== JSON.stringify({ ...applied, page: 1 });

  return (
    <div className="space-y-6">
      {/* Filter Workbench */}
      <div className="glass-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
              <SlidersHorizontal className="h-5 w-5 text-violet-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Custom Reel Intelligence Search
              </h2>
              <p className="text-xs text-slate-400">
                Filter across monitored profiles by publication date (<code className="text-violet-300">published_at</code>), engagement thresholds, and media availability.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAddAccount}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 transition-colors sm:self-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Account Here
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* 1. Account Selection */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Users className="h-3.5 w-3.5 text-violet-400" />
                Instagram Accounts
              </label>
              <span className="text-[11px] text-slate-400">
                {draft.accounts.length === 0
                  ? "All monitored accounts selected"
                  : `${draft.accounts.length} account(s) selected`}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, accounts: [] }))}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium transition-all",
                  draft.accounts.length === 0
                    ? "border-violet-500 bg-violet-600/25 text-white shadow-sm"
                    : "border-slate-700/80 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                )}
              >
                All Monitored ({accounts.length})
              </button>

              {accounts.map((acc) => {
                const isSelected = draft.accounts.includes(acc.username);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleToggleAccount(acc.username)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all",
                      isSelected
                        ? "border-blue-500 bg-blue-600/25 text-white"
                        : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white"
                    )}
                  >
                    <span>@{acc.username}</span>
                    <span className="rounded-md bg-black/35 px-1.5 py-0.5 text-[10px] font-mono-num text-slate-300">
                      {acc.reel_count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Date Filters (published_at) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Calendar className="h-3.5 w-3.5 text-blue-400" />
                Publication Date Range
              </label>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {DATE_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, date_preset: preset.value }))
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all",
                      draft.date_preset === preset.value
                        ? "border-violet-500 bg-violet-600/25 text-white"
                        : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {draft.date_preset === "custom" && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Start Date (published_at)
                    </label>
                    <input
                      type="date"
                      value={draft.start_date}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, start_date: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      End Date (published_at)
                    </label>
                    <input
                      type="date"
                      value={draft.end_date}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, end_date: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Keyword + Sorting */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Caption / Username
                </label>
                <div className="relative mt-2.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={draft.q}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, q: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleApplyFilters();
                    }}
                    placeholder="Keywords, #hashtags, @user..."
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Sort Results
                </label>
                <select
                  value={draft.sort_by}
                  onChange={(e) => handleSortChange(e.target.value as SortOption)}
                  className="mt-2.5 w-full rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Engagement Filters */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Filter className="h-3.5 w-3.5 text-violet-400" />
              Engagement Criteria
            </label>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Min Likes
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={draft.min_likes}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, min_likes: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Max Likes
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Any"
                  value={draft.max_likes}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, max_likes: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Min Comments
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={draft.min_comments}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, min_comments: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Max Comments
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Any"
                  value={draft.max_comments}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, max_comments: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Min Views
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Any"
                  value={draft.min_views}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, min_views: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Max Views
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Any"
                  value={draft.max_views}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, max_views: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* 4. Additional Toggles & Action Buttons */}
          <div className="flex flex-col justify-between gap-4 border-t border-slate-800/80 pt-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.has_video}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, has_video: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500"
                />
                Only Reels with video URLs
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.has_views}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, has_views: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500"
                />
                Only Reels with available view counts
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
              <button
                type="button"
                onClick={handleApplyFilters}
                disabled={loading}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 transition-all",
                  hasUnsavedChanges && "ring-2 ring-violet-400/50"
                )}
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Header + Bulk Actions */}
      <div className="glass-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-semibold text-white tabular-nums">
            {loading ? "Searching..." : `${formatNumber(results?.total ?? 0)} matching Reel(s)`}
          </span>
          {results && results.total > 0 && (
            <span className="text-xs text-slate-400 tabular-nums">
              · {formatCompactNumber(results.summary.total_likes)} likes ·{" "}
              {formatCompactNumber(results.summary.total_comments)} comments
              {results.summary.total_views !== null
                ? ` · ${formatCompactNumber(results.summary.total_views)} views`
                : ""}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentItems.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllOnPage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
            >
              {allCurrentSelected ? (
                <CheckSquare className="h-3.5 w-3.5 text-violet-400" />
              ) : (
                <Square className="h-3.5 w-3.5 text-slate-400" />
              )}
              {allCurrentSelected ? "Deselect Page" : "Select Page"}
            </button>
          )}

          {selectedShortcodes.length > 0 && (
            <>
              <span className="rounded-lg bg-violet-500/20 px-2.5 py-1 text-xs font-semibold text-violet-300">
                {selectedShortcodes.length} selected
              </span>
              <a
                href={selectedCsvUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export Selected
              </a>
              <button
                type="button"
                disabled={exportingSelected}
                onClick={handleExportSelectedSheets}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {exportingSelected ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                Selected to Sheets
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs text-slate-400 hover:text-slate-200 px-1.5"
              >
                Clear
              </button>
            </>
          )}

          {results && results.total > 0 && (
            <>
              <button
                type="button"
                disabled={exportingFiltered}
                onClick={handleExportFilteredSheets}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
              >
                {exportingFiltered ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                Filtered to Sheets
              </button>
              <a
                href={filteredCsvUrl}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export Filtered CSV
              </a>
            </>
          )}

          <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-900/80 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={cn(
                "rounded-lg p-1.5 transition-colors",
                viewMode === "grid"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="List view"
              className={cn(
                "rounded-lg p-1.5 transition-colors",
                viewMode === "list"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-white"
              )}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Results Area */}
      {error && (
        <div className="glass-card rounded-2xl border border-rose-500/30 p-6 text-center text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="glass-card h-80 animate-pulse rounded-2xl"
            />
          ))}
        </div>
      ) : currentItems.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <Search className="mx-auto h-10 w-10 text-slate-500" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No Reels match your filters
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Try widening your date range, lowering minimum likes/comments, or removing the view-count filter.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset All Filters
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {currentItems.map((reel) => (
            <ReelCard
              key={reel.shortcode}
              reel={reel}
              selected={selectedShortcodes.includes(reel.shortcode)}
              onToggleSelect={onToggleSelect}
              onOpenDetail={onOpenReel}
              viewMode="grid"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {currentItems.map((reel) => (
            <ReelCard
              key={reel.shortcode}
              reel={reel}
              selected={selectedShortcodes.includes(reel.shortcode)}
              onToggleSelect={onToggleSelect}
              onOpenDetail={onOpenReel}
              viewMode="list"
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {results && results.total_pages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-3 text-xs text-slate-300">
          <span>
            Page <strong className="text-white">{results.page}</strong> of{" "}
            <strong className="text-white">{results.total_pages}</strong> ({results.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={results.page <= 1}
              onClick={() => handlePageChange(results.page - 1)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 hover:bg-slate-800 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={results.page >= results.total_pages}
              onClick={() => handlePageChange(results.page + 1)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 hover:bg-slate-800 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
