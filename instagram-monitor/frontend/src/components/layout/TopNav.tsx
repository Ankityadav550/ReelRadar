import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Menu,
  Plus,
  Search,
  Settings,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { MonitoringStatusResponse, NavPage } from "../../types";
import { cn, formatDateTime } from "../../lib/utils";

interface TopNavProps {
  onOpenMobileMenu: () => void;
  onOpenAddAccount: () => void;
  onQuickSearch: (query: string) => void;
  onNavigate: (page: NavPage) => void;
  backendOnline: boolean;
  monitoring: MonitoringStatusResponse | null;
  pageTitle: string;
}

export function TopNav({
  onOpenMobileMenu,
  onOpenAddAccount,
  onQuickSearch,
  onNavigate,
  backendOnline,
  monitoring,
  pageTitle,
}: TopNavProps) {
  const [searchInput, setSearchInput] = useState("");
  const [showNotif, setShowNotif] = useState(false);

  const errorCount = monitoring?.account_errors?.length ?? 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(searchInput.trim());
  };

  return (
    <header className="glass-panel sticky top-0 z-30 border-b border-slate-800/80 px-4 py-3 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-2 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display truncate text-base font-bold text-white sm:text-lg">
              {pageTitle}
            </h1>
            <p className="hidden text-xs text-slate-400 sm:block">
              ReelRadar — Instagram Reel Intelligence Dashboard
            </p>
          </div>
        </div>

        {/* Search Bar */}
        <form
          onSubmit={handleSubmit}
          className="hidden md:flex flex-1 max-w-md items-center"
        >
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search captions or @username in Custom Search..."
              className="w-full rounded-xl border border-slate-700/70 bg-slate-900/80 py-2 pl-9 pr-16 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-violet-600 hover:text-white transition-colors"
            >
              Search
            </button>
          </div>
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Backend Status Pill */}
          <div
            title={
              backendOnline
                ? "FastAPI backend is connected"
                : "Cannot reach FastAPI backend"
            }
            className={cn(
              "hidden sm:inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium",
              backendOnline
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            )}
          >
            {monitoring?.collection_in_progress ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
                <span className="text-blue-300">Collecting...</span>
              </>
            ) : backendOnline ? (
              <>
                <Wifi className="h-3.5 w-3.5" />
                <span>API Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span>API Offline</span>
              </>
            )}
          </div>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotif((prev) => !prev)}
              className="relative rounded-xl border border-slate-700/70 bg-slate-900/80 p-2 text-slate-300 hover:border-slate-600 hover:text-white transition-colors"
              aria-label="Monitoring notifications"
            >
              <Bell className="h-4 w-4" />
              {errorCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-slate-950">
                  {errorCount}
                </span>
              )}
            </button>

            {showNotif && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowNotif(false)}
                />
                <div className="glass-card absolute right-0 z-50 mt-2 w-80 rounded-2xl p-4 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Monitoring Activity
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotif(false);
                        onNavigate("settings");
                      }}
                      className="text-[11px] text-violet-400 hover:text-violet-300"
                    >
                      System status
                    </button>
                  </div>

                  <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto text-xs">
                    {errorCount > 0 &&
                      monitoring?.account_errors.map((err) => (
                        <div
                          key={err.username}
                          className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-200"
                        >
                          <div className="flex items-center gap-1.5 font-semibold">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                            @{err.username}
                          </div>
                          <p className="mt-1 text-[11px] text-amber-200/80 leading-relaxed">
                            {err.last_error}
                          </p>
                        </div>
                      ))}

                    {monitoring?.recent_runs && monitoring.recent_runs.length > 0 ? (
                      monitoring.recent_runs.slice(0, 4).map((run) => (
                        <div
                          key={run.id}
                          className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5"
                        >
                          <CheckCircle2
                            className={cn(
                              "mt-0.5 h-3.5 w-3.5 shrink-0",
                              run.status === "success"
                                ? "text-emerald-400"
                                : "text-amber-400"
                            )}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-slate-200">
                              {run.target_username
                                ? `@${run.target_username}`
                                : "All active accounts"}{" "}
                              ({run.reels_saved} saved)
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatDateTime(run.finished_at || run.started_at)}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="py-4 text-center text-slate-400">
                        No collection runs recorded yet via API or scheduler.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="hidden sm:inline-flex rounded-xl border border-slate-700/70 bg-slate-900/80 p-2 text-slate-300 hover:border-slate-600 hover:text-white transition-colors"
            aria-label="Open Settings"
            title="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenAddAccount}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500 transition-all"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add Instagram Account</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>
    </header>
  );
}
