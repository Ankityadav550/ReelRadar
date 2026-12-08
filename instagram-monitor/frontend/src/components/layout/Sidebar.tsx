import {
  BarChart3,
  Film,
  LayoutDashboard,
  Radar,
  Search,
  Settings,
  Share2,
  Users,
  X,
} from "lucide-react";
import type { MonitoringStatusResponse, NavPage } from "../../types";
import { cn, formatDateTime } from "../../lib/utils";

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  accountCount: number;
  reelCount: number;
  selectedCount: number;
  monitoring: MonitoringStatusResponse | null;
  backendOnline: boolean;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "accounts", label: "Instagram Accounts", icon: Users },
  { id: "library", label: "Reel Library", icon: Film },
  { id: "search", label: "Custom Search", icon: Search, badge: "Core" },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "integrations", label: "Export & Integrations", icon: Share2 },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  accountCount,
  reelCount,
  selectedCount,
  monitoring,
  backendOnline,
}: SidebarProps) {
  const content = (
    <div className="flex h-full flex-col justify-between bg-[#080D1A]/95 border-r border-slate-800/80 px-3.5 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-5 border-b border-slate-800/70">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 shadow-lg shadow-violet-600/25">
              <Radar className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-display block text-base font-bold tracking-tight text-white">
                ReelRadar
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-violet-400">
                Reel Intelligence
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            let countPill: string | null = null;
            if (item.id === "accounts") countPill = String(accountCount);
            if (item.id === "library") countPill = String(reelCount);
            if (item.id === "integrations" && selectedCount > 0) {
              countPill = `${selectedCount} sel`;
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-gradient-to-r from-violet-600/25 to-blue-600/15 text-white border border-violet-500/35 shadow-sm"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-violet-400" : "text-slate-400"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-300 border border-violet-500/30">
                    {item.badge}
                  </span>
                )}
                {!item.badge && countPill && (
                  <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[11px] font-mono-num text-slate-300">
                    {countPill}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Monitoring Status Card */}
      <div className="mt-6 rounded-2xl border border-slate-800/80 bg-slate-900/65 p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Monitor Engine
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold",
              backendOnline
                ? monitoring?.collection_in_progress
                  ? "bg-blue-500/20 text-blue-300"
                  : "bg-emerald-500/15 text-emerald-300"
                : "bg-rose-500/15 text-rose-300"
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                backendOnline
                  ? monitoring?.collection_in_progress
                    ? "animate-ping bg-blue-400"
                    : "bg-emerald-400"
                  : "bg-rose-400"
              )}
            />
            {backendOnline
              ? monitoring?.collection_in_progress
                ? "Collecting"
                : "Online"
              : "Offline"}
          </span>
        </div>

        <div className="mt-2.5 space-y-1.5 text-[11px] text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <span>Last sync</span>
            <span className="truncate text-slate-200">
              {monitoring?.last_successful_collection_at
                ? formatDateTime(monitoring.last_successful_collection_at)
                : "No runs yet"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Interval</span>
            <span className="text-slate-200">
              Every {monitoring?.scheduler_interval_minutes ?? 30}m
            </span>
          </div>
          {monitoring && monitoring.account_errors.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onNavigate("accounts");
                onCloseMobile();
              }}
              className="mt-1 w-full rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-left text-[11px] text-amber-300 hover:bg-amber-500/20 transition-colors"
            >
              {monitoring.account_errors.length} account notice(s)
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{content}</aside>
        </div>
      )}
    </>
  );
}
