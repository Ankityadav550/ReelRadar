import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import type { AccountItem, MonitoringStatusResponse } from "../types";
import { cn, formatCompactNumber, formatDateTime, formatNumber } from "../lib/utils";

interface InstagramAccountsPageProps {
  accounts: AccountItem[];
  loading: boolean;
  monitoring: MonitoringStatusResponse | null;
  onOpenAddAccount: () => void;
  onToggleActive: (account: AccountItem) => Promise<void>;
  onCollectAccount: (username: string) => Promise<void>;
  onCollectAll: () => Promise<void>;
  onDeleteAccount: (
    username: string,
    deleteReels: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onViewAccountReels: (username: string) => void;
  collectingUsers: Record<string, boolean>;
  collectingAll: boolean;
}

function CollectionStatusBadge({ account }: { account: AccountItem }) {
  const status = account.last_collection_status || "pending_first_check";
  const label = account.collection_status_label || "Pending first check";

  const badgeConfig: Record<
    string,
    { classes: string; icon: React.ReactNode }
  > = {
    pending_first_check: {
      classes: "border-slate-700 bg-slate-800/70 text-slate-300",
      icon: <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />,
    },
    queued: {
      classes: "border-indigo-500/35 bg-indigo-500/15 text-indigo-200",
      icon: <Clock className="h-3.5 w-3.5 text-indigo-300 shrink-0" />,
    },
    collecting: {
      classes: "border-blue-500/40 bg-blue-500/15 text-blue-200",
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-300 shrink-0" />,
    },
    completed: {
      classes: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />,
    },
    no_new_reels: {
      classes: "border-teal-500/30 bg-teal-500/10 text-teal-200",
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-teal-400 shrink-0" />,
    },
    failed: {
      classes: "border-rose-500/35 bg-rose-500/10 text-rose-200",
      icon: <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />,
    },
    private_account: {
      classes: "border-amber-500/35 bg-amber-500/10 text-amber-200",
      icon: <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />,
    },
    access_restricted: {
      classes: "border-amber-500/35 bg-amber-500/10 text-amber-200",
      icon: <ShieldAlert className="h-3.5 w-3.5 text-amber-400 shrink-0" />,
    },
  };

  const cfg = badgeConfig[status] || badgeConfig.pending_first_check;

  return (
    <div className="space-y-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
          cfg.classes
        )}
      >
        {cfg.icon}
        <span>{label}</span>
      </span>

      {(status === "completed" || status === "no_new_reels") && (
        <p className="text-[11px] text-slate-400 tabular-nums">
          Last run: {account.last_collected_count} checked ·{" "}
          <span className={account.last_new_reels_count > 0 ? "text-emerald-300 font-medium" : ""}>
            {account.last_new_reels_count} new
          </span>
        </p>
      )}

      {account.last_error && status !== "queued" && status !== "collecting" && (
        <div
          className="flex items-start gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-200"
          title={account.last_error}
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
          <span className="line-clamp-2">{account.last_error}</span>
        </div>
      )}
    </div>
  );
}

export function InstagramAccountsPage({
  accounts,
  loading,
  monitoring,
  onOpenAddAccount,
  onToggleActive,
  onCollectAccount,
  onCollectAll,
  onDeleteAccount,
  onViewAccountReels,
  collectingUsers,
  collectingAll,
}: InstagramAccountsPageProps) {
  const [togglingUser, setTogglingUser] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<AccountItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleToggle = async (account: AccountItem) => {
    setTogglingUser(account.username);
    try {
      await onToggleActive(account);
    } finally {
      setTogglingUser(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteUser) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const outcome = await onDeleteAccount(confirmDeleteUser.username, true);
      if (outcome.ok) {
        setConfirmDeleteUser(null);
      } else {
        setDeleteError(outcome.error || "Could not delete account.");
      }
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = accounts.filter((a) => a.active).length;
  const totalReels = accounts.reduce((acc, a) => acc + a.reel_count, 0);
  const activeJobsCount = monitoring?.active_jobs_count ?? 0;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
            <Users className="h-3.5 w-3.5" />
            Profile Management
          </div>
          <p className="mt-1 text-sm text-slate-300">
            <strong className="text-white">{accounts.length}</strong> monitored account(s) ·{" "}
            <strong className="text-emerald-300">{activeCount}</strong> active ·{" "}
            <strong className="text-white">{formatNumber(totalReels)}</strong> collected Reels
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={activeCount === 0 || collectingAll}
            onClick={onCollectAll}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${collectingAll ? "animate-spin" : ""}`} />
            Collect All Accounts
          </button>

          <button
            type="button"
            onClick={onOpenAddAccount}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/25 hover:from-violet-500 hover:to-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add Instagram Account
          </button>
        </div>
      </div>

      {/* Live Queue Status Banner */}
      {activeJobsCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-500/35 bg-blue-950/35 px-4 py-3 text-xs text-blue-200">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 animate-spin text-blue-400 shrink-0" />
            <span>
              Background worker processing{" "}
              <strong className="text-white">{activeJobsCount}</strong> account job(s)
              {monitoring?.collecting_jobs_count ? ` (${monitoring.collecting_jobs_count} collecting` : ""}
              {monitoring?.queued_jobs_count ? `, ${monitoring.queued_jobs_count} queued` : ""}
              {monitoring?.collecting_jobs_count ? ")" : ""}. Status updates automatically.
            </span>
          </div>
        </div>
      )}

      {/* Private profile disclaimer */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-500/25 bg-blue-950/25 p-4 text-xs text-blue-200">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
        <p className="leading-relaxed">
          ReelRadar collects publicly accessible video/Reel posts via Instaloader automatically when accounts are added and every 30 minutes via APScheduler. Private Instagram profiles cannot be accessed without authorization and display a <strong className="text-white">Private account</strong> status.
        </p>
      </div>

      {loading && accounts.length === 0 ? (
        <div className="glass-card h-64 animate-pulse rounded-2xl" />
      ) : accounts.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-500" />
          <h3 className="mt-3 text-base font-semibold text-white">
            No Instagram accounts monitored yet
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Add a public Instagram username or profile URL — automatic collection will be queued immediately.
          </p>
          <button
            type="button"
            onClick={onOpenAddAccount}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            <Plus className="h-4 w-4" />
            Add First Account
          </button>
        </div>
      ) : (
        <div className="glass-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-3.5">Account</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Collected Reels</th>
                  <th className="px-4 py-3.5">Latest Collection</th>
                  <th className="px-4 py-3.5">Collection Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {accounts.map((acc) => {
                  const statusCode = acc.last_collection_status || "pending_first_check";
                  const isJobActive =
                    statusCode === "queued" ||
                    statusCode === "collecting" ||
                    !!collectingUsers[acc.username];
                  const isToggling = togglingUser === acc.username;

                  return (
                    <tr
                      key={acc.id}
                      className="hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-white">
                            @{acc.username}
                          </span>
                          <a
                            href={acc.profile_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-violet-400 hover:text-violet-300"
                          >
                            <span className="truncate max-w-[220px]">{acc.profile_url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                            acc.active
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : "border-slate-700 bg-slate-800 text-slate-400"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              acc.active ? "bg-emerald-400" : "bg-slate-500"
                            )}
                          />
                          {acc.active ? "Active" : "Paused"}
                        </span>
                      </td>

                      <td className="px-4 py-4 tabular-nums">
                        <p className="text-sm font-bold text-white">
                          {formatNumber(acc.reel_count)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatCompactNumber(acc.total_likes)} likes
                        </p>
                      </td>

                      <td className="px-4 py-4">
                        <p className="text-slate-200">
                          {formatDateTime(acc.last_collected_at)}
                        </p>
                        {acc.last_successful_collection_at && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Last success: {formatDateTime(acc.last_successful_collection_at)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4 max-w-[270px]">
                        <CollectionStatusBadge account={acc} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isJobActive}
                            onClick={() => onCollectAccount(acc.username)}
                            title={
                              isJobActive
                                ? "Collection already queued or running"
                                : "Collect accessible Reels now"
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isJobActive ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            {statusCode === "collecting"
                              ? "Collecting"
                              : statusCode === "queued"
                              ? "Queued"
                              : "Collect"}
                          </button>

                          <button
                            type="button"
                            onClick={() => onViewAccountReels(acc.username)}
                            title="View account's Reels in Custom Search"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                          >
                            <Film className="h-3.5 w-3.5" />
                            Reels
                          </button>

                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleToggle(acc)}
                            title={acc.active ? "Pause monitoring" : "Resume monitoring"}
                            className="rounded-lg border border-slate-700 bg-slate-800/70 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-50"
                          >
                            {isToggling ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : acc.active ? (
                              <PauseCircle className="h-3.5 w-3.5 text-amber-300" />
                            ) : (
                              <PlayCircle className="h-3.5 w-3.5 text-emerald-300" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setConfirmDeleteUser(acc);
                            }}
                            title="Delete Account"
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white">
              Delete @{confirmDeleteUser.username}?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Deleting <strong>@{confirmDeleteUser.username}</strong> will remove this account from monitoring, cancel any queued collection jobs, and permanently delete all{" "}
              <strong className="text-rose-300">{confirmDeleteUser.reel_count}</strong>{" "}
              associated Reel(s) from both <strong className="text-white">SQLite</strong> and{" "}
              <strong className="text-white">Google Sheets</strong>.
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Other monitored accounts, their Reels, and your Google Spreadsheet will remain intact.
            </p>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>This action cannot be undone.</span>
            </div>

            {deleteError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/60 p-3 text-xs text-rose-200 leading-relaxed">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDeleteUser(null);
                }}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete Account &amp; Reels
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
