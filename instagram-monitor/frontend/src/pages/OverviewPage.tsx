import {
  Activity,
  ArrowRight,
  CalendarClock,
  Eye,
  Film,
  Heart,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  NavPage,
  OverviewAnalyticsResponse,
  ReelItem,
} from "../types";
import {
  formatCompactNumber,
  formatNumber,
  formatShortDate,
} from "../lib/utils";
import { ReelThumbnail } from "../components/reels/ReelThumbnail";

interface OverviewPageProps {
  data: OverviewAnalyticsResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenAddAccount: () => void;
  onOpenReel: (reel: ReelItem) => void;
  onCollectAll: () => void;
  collectingAll: boolean;
}

export function OverviewPage({
  data,
  loading,
  error,
  onRefresh,
  onNavigate,
  onOpenAddAccount,
  onOpenReel,
  onCollectAll,
  collectingAll,
}: OverviewPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="glass-card h-28 animate-pulse rounded-2xl p-5"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card h-80 animate-pulse rounded-2xl" />
          <div className="glass-card h-80 animate-pulse rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="glass-card rounded-2xl border border-rose-500/30 p-8 text-center">
        <p className="text-base font-semibold text-rose-300">
          Unable to load dashboard overview
        </p>
        <p className="mt-1 text-sm text-slate-400">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    );
  }

  const summary = data?.summary;
  const isEmpty = !summary || (summary.total_accounts === 0 && summary.total_reels === 0);

  if (isEmpty) {
    return (
      <div className="glass-card rounded-2xl p-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
          <Film className="h-7 w-7 text-violet-300" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-white">
          Welcome to ReelRadar
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Your database currently has no monitored accounts or collected Reels.
          Add a public Instagram profile to begin collecting Reels and tracking
          engagement intelligence.
        </p>
        <button
          type="button"
          onClick={onOpenAddAccount}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add Instagram Account
        </button>
      </div>
    );
  }

  const statCards = [
    {
      label: "Monitored Accounts",
      value: formatNumber(summary.total_accounts),
      sub: `${summary.active_accounts} active`,
      icon: Users,
      accent: "from-violet-500/20 to-indigo-500/10 text-violet-300 border-violet-500/25",
    },
    {
      label: "Collected Reels",
      value: formatNumber(summary.total_reels),
      sub: "Total stored in SQLite",
      icon: Film,
      accent: "from-blue-500/20 to-cyan-500/10 text-blue-300 border-blue-500/25",
    },
    {
      label: "Collected Today",
      value: formatNumber(summary.reels_collected_today),
      sub: "First seen today",
      icon: CalendarClock,
      accent: "from-emerald-500/20 to-teal-500/10 text-emerald-300 border-emerald-500/25",
    },
    {
      label: "Total Likes",
      value: formatCompactNumber(summary.total_likes),
      sub: `Avg ${formatCompactNumber(Math.round(summary.avg_likes))} / reel`,
      icon: Heart,
      accent: "from-rose-500/20 to-pink-500/10 text-rose-300 border-rose-500/25",
    },
    {
      label: "Total Comments",
      value: formatCompactNumber(summary.total_comments),
      sub: `Avg ${formatCompactNumber(Math.round(summary.avg_comments))} / reel`,
      icon: MessageCircle,
      accent: "from-sky-500/20 to-blue-500/10 text-sky-300 border-sky-500/25",
    },
    {
      label: "Total Views",
      value:
        summary.total_views !== null
          ? formatCompactNumber(summary.total_views)
          : "Unavailable",
      sub:
        summary.views_available_count > 0
          ? `${summary.views_available_count} of ${summary.total_reels} reels with views`
          : "Not provided by Instagram yet",
      icon: Eye,
      accent: "from-purple-500/20 to-violet-500/10 text-purple-300 border-purple-500/25",
    },
  ];

  const timeSeries = (data?.reels_over_time || []).map((row) => ({
    ...row,
    label: row.date.slice(5),
  }));

  const topAccountsChart = (data?.top_accounts || []).map((acc) => ({
    ...acc,
    handle: `@${acc.username}`,
  }));

  return (
    <div className="space-y-6">
      {/* Action Hero Strip */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
            <Activity className="h-3.5 w-3.5" />
            Live Intelligence Summary
          </div>
          <p className="mt-1 text-sm text-slate-300">
            Tracking <strong className="text-white">{summary.total_accounts}</strong> Instagram profile(s) with{" "}
            <strong className="text-white">{summary.total_reels}</strong> collected Reels.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("search")}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 transition-colors"
          >
            <Search className="h-3.5 w-3.5" />
            Open Custom Search
          </button>
          <button
            type="button"
            disabled={collectingAll}
            onClick={onCollectAll}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${collectingAll ? "animate-spin" : ""}`} />
            {collectingAll ? "Collection Running..." : "Collect Active Accounts"}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="glass-card rounded-2xl p-4 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">
                  {card.label}
                </span>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-xl border bg-gradient-to-br ${card.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-white tabular-nums">
                {card.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Reels Published Over Time
              </h2>
              <p className="text-xs text-slate-400">
                Reel volume by Instagram publication date
              </p>
            </div>
          </div>
          {timeSeries.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-500">
              No publication timeline data available yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="label" stroke="#64748B" fontSize={11} />
                  <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(139,92,246,0.35)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="reels_count"
                    name="Reels"
                    fill="#7C3AED"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Engagement Trends
              </h2>
              <p className="text-xs text-slate-400">
                Likes &amp; comments across collected Reels by date
              </p>
            </div>
          </div>
          {timeSeries.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-500">
              No engagement timeline data available yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeSeries}>
                  <defs>
                    <linearGradient id="likesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="commentsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="label" stroke="#64748B" fontSize={11} />
                  <YAxis stroke="#64748B" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(59,130,246,0.35)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="likes"
                    name="Likes"
                    stroke="#8B5CF6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#likesGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="comments"
                    name="Comments"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#commentsGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Top Accounts + Most Popular Reels */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="glass-card rounded-2xl p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Top-Performing Accounts
              </h2>
              <p className="text-xs text-slate-400">
                Ranked by cumulative likes
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {topAccountsChart.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No account engagement data collected yet.
            </p>
          ) : (
            <div className="space-y-3">
              {topAccountsChart.map((acc) => (
                <div
                  key={acc.username}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      @{acc.username}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {acc.reel_count} reels · Avg {formatCompactNumber(Math.round(acc.avg_likes))} likes
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-bold text-violet-300">
                      {formatCompactNumber(acc.total_likes)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatCompactNumber(acc.total_comments)} comments
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 xl:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Most Popular Reels
              </h2>
              <p className="text-xs text-slate-400">
                Highest-liked Reels in your monitored database
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("library")}
              className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300"
            >
              View Library
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {!data?.top_reels || data.top_reels.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No Reels collected yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {data.top_reels.map((reel) => (
                <button
                  key={reel.shortcode}
                  type="button"
                  onClick={() => onOpenReel(reel)}
                  className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 p-2.5 text-left hover:border-violet-500/45 hover:bg-slate-900/90 transition-all"
                >
                  <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-800">
                    <ReelThumbnail
                      shortcode={reel.shortcode}
                      thumbnailUrl={reel.thumbnail_url}
                      alt={reel.shortcode}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-white">
                        @{reel.username}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {formatShortDate(reel.published_at)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                      {reel.caption?.trim() || "No caption"}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] tabular-nums">
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <Heart className="h-3 w-3 text-rose-400" />
                        {formatCompactNumber(reel.likes)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-blue-300">
                        <MessageCircle className="h-3 w-3 text-blue-400" />
                        {formatCompactNumber(reel.comments)}
                      </span>
                      {reel.views !== null && (
                        <span className="inline-flex items-center gap-1 text-violet-300">
                          <Eye className="h-3 w-3 text-violet-400" />
                          {formatCompactNumber(reel.views)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
