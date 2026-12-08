import { useEffect, useState } from "react";
import {
  CheckSquare,
  Download,
  FileSpreadsheet,
  Film,
  LayoutGrid,
  List,
  Loader2,
  Search,
  Square,
} from "lucide-react";
import type { ReelItem, ReelSearchResponse, SortOption } from "../types";
import { api } from "../services/api";
import { cn, formatNumber } from "../lib/utils";
import { ReelCard } from "../components/reels/ReelCard";

interface ReelLibraryPageProps {
  selectedShortcodes: string[];
  onToggleSelect: (shortcode: string) => void;
  onSelectMany: (shortcodes: string[]) => void;
  onClearSelection: () => void;
  onOpenReel: (reel: ReelItem) => void;
  onExportSelectedToSheets: (shortcodes: string[]) => Promise<void>;
}

export function ReelLibraryPage({
  selectedShortcodes,
  onToggleSelect,
  onSelectMany,
  onClearSelection,
  onOpenReel,
  onExportSelectedToSheets,
}: ReelLibraryPageProps) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [data, setData] = useState<ReelSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendingSheets, setSendingSheets] = useState(false);

  const loadLibrary = async (qVal: string, sortVal: SortOption, pageVal: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchReels({
        q: qVal,
        sort_by: sortVal,
        page: pageVal,
        page_size: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Reel Library.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLibrary(query, sortBy, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, page]);

  const items = data?.items || [];
  const allOnPageSelected =
    items.length > 0 &&
    items.every((r) => selectedShortcodes.includes(r.shortcode));

  const handleTogglePage = () => {
    if (allOnPageSelected) {
      const pageSet = new Set(items.map((r) => r.shortcode));
      onSelectMany(selectedShortcodes.filter((s) => !pageSet.has(s)));
    } else {
      onSelectMany(
        Array.from(new Set([...selectedShortcodes, ...items.map((r) => r.shortcode)]))
      );
    }
  };

  const handleExportSelected = async () => {
    if (selectedShortcodes.length === 0) return;
    setSendingSheets(true);
    try {
      await onExportSelectedToSheets(selectedShortcodes);
    } finally {
      setSendingSheets(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-4 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setPage(1);
                  loadLibrary(query, sortBy, 1);
                }
              }}
              placeholder="Search Reel captions or @username..."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 py-2 pl-9 pr-20 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={() => {
                setPage(1);
                loadLibrary(query, sortBy, 1);
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
            >
              Find
            </button>
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setPage(1);
              setSortBy(e.target.value as SortOption);
            }}
            className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="most_likes">Most likes</option>
            <option value="least_likes">Least likes</option>
            <option value="most_comments">Most comments</option>
            <option value="most_views">Most views</option>
          </select>

          <span className="text-xs text-slate-400 tabular-nums">
            {data ? `${formatNumber(data.total)} Reels` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleTogglePage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {allOnPageSelected ? (
                <CheckSquare className="h-3.5 w-3.5 text-violet-400" />
              ) : (
                <Square className="h-3.5 w-3.5 text-slate-400" />
              )}
              {allOnPageSelected ? "Deselect Page" : "Select Page"}
            </button>
          )}

          {selectedShortcodes.length > 0 && (
            <>
              <a
                href={api.getCsvExportUrl({ shortcodes: selectedShortcodes })}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export ({selectedShortcodes.length})
              </a>
              <button
                type="button"
                disabled={sendingSheets}
                onClick={handleExportSelected}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {sendingSheets ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                Export to Sheets ({selectedShortcodes.length})
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="text-xs text-slate-400 hover:text-white px-1.5"
              >
                Clear
              </button>
            </>
          )}

          <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-900/80 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Grid view"
              className={cn(
                "rounded-lg p-1.5",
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
                "rounded-lg p-1.5",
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

      {error && (
        <div className="glass-card rounded-2xl border border-rose-500/30 p-6 text-center text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="glass-card h-80 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <Film className="mx-auto h-10 w-10 text-slate-500" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No Reels found in library
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Collect Reels from an active public Instagram account or clear your search term.
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((reel) => (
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
          {items.map((reel) => (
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

      {data && data.total_pages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-3 text-xs text-slate-300">
          <span>
            Page <strong className="text-white">{data.page}</strong> of{" "}
            <strong className="text-white">{data.total_pages}</strong> ({data.total} Reels)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 px-3 py-1.5 hover:bg-slate-800 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={data.page >= data.total_pages}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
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
