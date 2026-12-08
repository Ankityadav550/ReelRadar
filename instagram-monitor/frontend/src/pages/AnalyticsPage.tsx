import { useEffect, useState } from "react";
import {
  BarChart3,
  Calendar,
  ExternalLink,
  Eye,
  Heart,
  Info,
  MessageCircle,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AccountItem,
  DatePreset,
  DetailedAnalyticsResponse,
  ReelItem,
} from "../types";
import { api } from "../services/api";
import { cn, formatCompactNumber, formatNumber, formatShortDate } from "../lib/utils";

interface AnalyticsPageProps {
  accounts: AccountItem[];
  onOpenReel: (reel: ReelItem) => void;
}

const PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "last_7_days", label: "Last 7 days" },
  { value: "last_30_days", label: "Last 30 days" },
  { value: "last_90_days", label: "Last 90 days" },
  { value: "this_month", label: "This month" },
  { value: "custom", label: "Custom" },
];

export function AnalyticsPage({ accounts, onOpenReel }: AnalyticsPageProps) {
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [trendMode, setTrendMode] = useState<"daily" | "weekly">("daily");
  const [data, setData] = useState<DetailedAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDetailedAnalytics({
        accounts: selectedAccounts,
        date_preset: datePreset,
        start_date: datePreset === "custom" ? startDate : undefined,
        end_date: datePreset === "custom" ? endDate : undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAccounts, datePreset, startDate, endDate]);

  const toggleAccount = (username: string) => {
    setSelectedAccounts((prev) =>
      prev.includes(username)
        ? prev.filter((u) => u !== username)
        : [...prev, username]
    );
  };

  const trendSeries =
    trendMode === "daily"
      ? (data?.daily_trends || []).map((d) => ({ ...d, label: d.date.slice(5) }))
      : (data?.weekly_trends || []).map((w) => ({ ...w, label: w.week }));

  const topLikesChart = (data?.top_by_likes || []).map((r) => ({
    label: `@${r.username} (${r.shortcode.slice(0, 5)})`,
    likes: r.likes ?? 0,
    comments: r.comments ?? 0,
    shortcode: r.shortcode,
  }));

  const accountChart = (data?.account_breakdown || []).map((a) => ({
    handle: `@${a.username}`,
    reel_count: a.reel_count,
    total_likes: a.total_likes,
    total_comments: a.total_comments,
    avg_likes: a.avg_likes,
  }));

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
              <BarChart3 className="h-5 w-5 text-violet-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Engagement &amp; Trend Analytics
              </h2>
              <p className="text-xs text-slate-400">
                Computed directly from collected SQLite Reel metrics (missing views are excluded, never treated as zero).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="mr-1 h-4 w-4 text-slate-400" />
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setDatePreset(p.value)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  datePreset === p.value
                    ? "border-violet-500 bg-violet-600/25 text-white"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedAccounts([])}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium",
                selectedAccounts.length === 0
                  ? "border-violet-500 bg-violet-600/25 text-white"
                  : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
              )}
            >
              All Accounts
            </button>
            {accounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => toggleAccount(acc.username)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs font-medium",
                  selectedAccounts.includes(acc.username)
                    ? "border-blue-500 bg-blue-600/25 text-white"
                    : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
                )}
              >
                @{acc.username}
              </button>
            ))}
          </div>

          {datePreset === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
              />
              <span className="text-xs text-slate-500">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
              />
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="glass-card rounded-2xl border border-rose-500/30 p-6 text-center text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="glass-card h-80 animate-pulse rounded-2xl" />
          <div className="glass-card h-80 animate-pulse rounded-2xl" />
        </div>
      ) : (
        <>
          {/* Charts: Account Breakdown + Daily/Weekly Trends */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Account-wise Reel Count &amp; Engagement
                  </h3>
                  <p className="text-xs text-slate-400">
                    Comparing total likes and Reel count per account
                  </p>
                </div>
              </div>
              {accountChart.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  No account metrics in this range.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={accountChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                      <XAxis dataKey="handle" stroke="#64748B" fontSize={11} />
                      <YAxis yAxisId="left" stroke="#8B5CF6" fontSize={11} />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        stroke="#3B82F6"
                        fontSize={11}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0F172A",
                          border: "1px solid rgba(139,92,246,0.35)",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar
                        yAxisId="left"
                        dataKey="total_likes"
                        name="Total Likes"
                        fill="#8B5CF6"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        yAxisId="right"
                        dataKey="reel_count"
                        name="Reels Count"
                        fill="#3B82F6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="glass-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                    <TrendingUp className="h-4 w-4 text-blue-400" />
                    Collection &amp; Engagement Trends
                  </h3>
                  <p className="text-xs text-slate-400">
                    Daily vs weekly Reels &amp; engagement volume
                  </p>
                </div>
                <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTrendMode("daily")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium",
                      trendMode === "daily"
                        ? "bg-violet-600 text-white"
                        : "text-slate-400 hover:text-white"
                    )}
                  >
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendMode("weekly")}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium",
                      trendMode === "weekly"
                        ? "bg-violet-600 text-white"
                        : "text-slate-400 hover:text-white"
                    )}
                  >
                    Weekly
                  </button>
                </div>
              </div>

              {trendSeries.length === 0 ? (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  No trend data available for selected filters.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendSeries}>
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
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Line
                        type="monotone"
                        dataKey="likes"
                        name="Likes"
                        stroke="#EC4899"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="comments"
                        name="Comments"
                        stroke="#3B82F6"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Top 10 Likes Visual Chart */}
          <div className="glass-card rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-white">
              Top 10 Reels by Likes
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Click any item in the leaderboards below to inspect full Reel metadata
            </p>
            {topLikesChart.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No Reels available in this filter window.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topLikesChart} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis type="number" stroke="#64748B" fontSize={11} />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={150}
                      stroke="#94A3B8"
                      fontSize={11}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0F172A",
                        border: "1px solid rgba(139,92,246,0.35)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="likes"
                      name="Likes"
                      fill="#7C3AED"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Top 10 Leaderboards Grid */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            {/* Top 10 Likes */}
            <LeaderboardCard
              title="Top 10 by Likes"
              icon={<Heart className="h-4 w-4 text-rose-400" />}
              reels={data?.top_by_likes || []}
              metricKey="likes"
              emptyText="No Reels found."
              onOpenReel={onOpenReel}
            />

            {/* Top 10 Comments */}
            <LeaderboardCard
              title="Top 10 by Comments"
              icon={<MessageCircle className="h-4 w-4 text-blue-400" />}
              reels={data?.top_by_comments || []}
              metricKey="comments"
              emptyText="No Reels found."
              onOpenReel={onOpenReel}
            />

            {/* Top 10 Views (excluding null) */}
            <LeaderboardCard
              title="Top 10 by Views"
              icon={<Eye className="h-4 w-4 text-violet-400" />}
              reels={data?.top_by_views || []}
              metricKey="views"
              emptyText="Instagram did not provide view counts for any Reels in this range. Unavailable views are excluded rather than shown as 0."
              onOpenReel={onOpenReel}
            />
          </div>
        </>
      )}
    </div>
  );
}

function LeaderboardCard({
  title,
  icon,
  reels,
  metricKey,
  emptyText,
  onOpenReel,
}: {
  title: string;
  icon: React.ReactNode;
  reels: ReelItem[];
  metricKey: "likes" | "comments" | "views";
  emptyText: string;
  onOpenReel: (reel: ReelItem) => void;
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <h3 className="text-sm font-semibold text-white">{title}</h3>
      </div>

      {reels.length === 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <span>{emptyText}</span>
        </div>
      ) : (
        <div className="space-y-2">
          {reels.map((reel, idx) => {
            const val = reel[metricKey];
            const igUrl =
              reel.reel_url || `https://www.instagram.com/reel/${reel.shortcode}/`;
            return (
              <div
                key={reel.shortcode}
                onClick={() => onOpenReel(reel)}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-900/50 px-3 py-2 hover:border-violet-500/40 hover:bg-slate-900 transition-colors"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[11px] font-bold text-slate-300 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">
                      @{reel.username}
                    </p>
                    <p className="truncate text-[11px] text-slate-400">
                      {reel.caption?.trim() || formatShortDate(reel.published_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-xs font-bold text-slate-100 tabular-nums"
                    title={formatNumber(val)}
                  >
                    {formatCompactNumber(val)}
                  </span>
                  <a
                    href={igUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-slate-400 hover:text-violet-300"
                    title="Open on Instagram"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
