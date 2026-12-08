import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Loader2,
  Lock,
  RefreshCw,
  Server,
  Settings,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { MonitoringStatusResponse, OrphansInspectResponse } from "../types";
import { api, API_BASE_URL } from "../services/api";
import { cn, formatDateTime } from "../lib/utils";

interface SettingsPageProps {
  backendOnline: boolean;
  monitoring: MonitoringStatusResponse | null;
  onRefreshStatus: () => Promise<void>;
  onOrphansCleaned?: (message: string) => Promise<void>;
}

export function SettingsPage({
  backendOnline,
  monitoring,
  onRefreshStatus,
  onOrphansCleaned,
}: SettingsPageProps) {
  const [testing, setTesting] = useState(false);
  const [orphans, setOrphans] = useState<OrphansInspectResponse | null>(null);
  const [loadingOrphans, setLoadingOrphans] = useState(false);
  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [orphanError, setOrphanError] = useState<string | null>(null);

  const loadOrphans = async () => {
    setLoadingOrphans(true);
    setOrphanError(null);
    try {
      const res = await api.inspectOrphans();
      setOrphans(res);
    } catch (err) {
      setOrphanError(err instanceof Error ? err.message : "Failed to inspect orphan records.");
    } finally {
      setLoadingOrphans(false);
    }
  };

  useEffect(() => {
    loadOrphans();
  }, []);

  const handleCleanupOrphans = async () => {
    setCleaningOrphans(true);
    setOrphanError(null);
    try {
      const res = await api.cleanupOrphans();
      setConfirmCleanup(false);
      await loadOrphans();
      if (onOrphansCleaned) {
        await onOrphansCleaned(res.message);
      }
    } catch (err) {
      setOrphanError(err instanceof Error ? err.message : "Orphan cleanup failed.");
    } finally {
      setCleaningOrphans(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      await onRefreshStatus();
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* System & Connection Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30">
                <Server className="h-5 w-5 text-violet-300" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Backend Connection
                </h2>
                <p className="text-xs text-slate-400">
                  Configured via <code className="text-slate-300">VITE_API_BASE_URL</code>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
              Check Health
            </button>
          </div>

          <div className="mt-5 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">API Base URL</span>
              <code className="font-mono-num text-violet-300">{API_BASE_URL}</code>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Connectivity</span>
              {backendOnline ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                  <Wifi className="h-4 w-4" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-300">
                  <WifiOff className="h-4 w-4" />
                  Disconnected
                </span>
              )}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Collection In Progress</span>
              <span className="font-semibold text-slate-200">
                {monitoring?.collection_in_progress ? "Yes (running)" : "Idle"}
              </span>
            </div>
          </div>
        </div>

        {/* Monitoring Schedule */}
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600/30 to-cyan-600/30 border border-blue-500/30">
              <Clock className="h-5 w-5 text-blue-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Scheduler &amp; Collection Diagnostics
              </h2>
              <p className="text-xs text-slate-400">
                APScheduler automatic cycle every {monitoring?.scheduler_interval_minutes ?? 30} minutes
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Last Successful Collection</span>
              <span className="text-slate-200">
                {monitoring?.last_successful_collection_at
                  ? formatDateTime(monitoring.last_successful_collection_at)
                  : "No completed runs recorded yet"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Next Scheduled Collection</span>
              <span className="text-slate-200">
                {monitoring?.next_scheduled_collection_at
                  ? formatDateTime(monitoring.next_scheduled_collection_at)
                  : "Run scheduler.py to activate timer"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3.5 py-2.5">
              <span className="text-slate-400">Accounts with Access Errors</span>
              <span className="text-slate-200">
                {monitoring?.account_errors?.length ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Security & Access Guidelines */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Lock className="h-4 w-4 text-violet-400" />
          Security &amp; Instagram Access Policy
        </div>
        <div className="mt-3 grid grid-cols-1 gap-4 text-xs text-slate-300 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 leading-relaxed">
            <p className="font-semibold text-white mb-1">Backend-Only Service Account Credentials</p>
            Google Sheets authentication uses a Google Cloud Service Account JSON key configured exclusively on the FastAPI backend via <code className="text-violet-300">.env</code> (<code className="text-slate-200">GOOGLE_SERVICE_ACCOUNT_FILE</code>, <code className="text-slate-200">GOOGLE_SPREADSHEET_ID</code>). No credentials are bundled into frontend JavaScript or exposed via API responses.
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 leading-relaxed">
            <p className="font-semibold text-white mb-1">Public Data &amp; Rate Limits</p>
            Instaloader only collects publicly accessible Reels. Private accounts, login-gated requests, or rate-limited profiles surface explicit error states on the Accounts page rather than failing silently.
          </div>
        </div>
      </div>

      {/* Database & Google Sheets Orphan Maintenance */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 text-violet-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Orphan Reels Inspection &amp; Cleanup
              </h3>
              <p className="text-xs text-slate-400">
                Reels whose usernames no longer exist in the monitored accounts table
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingOrphans}
              onClick={loadOrphans}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingOrphans ? "animate-spin" : ""}`} />
              Scan Orphans
            </button>

            {orphans &&
              (orphans.sqlite_orphan_count > 0 ||
                orphans.google_sheets.orphan_rows.length > 0) && (
                <button
                  type="button"
                  onClick={() => setConfirmCleanup(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clean Up Orphans
                </button>
              )}
          </div>
        </div>

        {orphanError && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {orphanError}
          </div>
        )}

        {orphans && (
          <div className="mt-4 grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="font-semibold text-white">
                SQLite Orphan Reels: {orphans.sqlite_orphan_count}
              </p>
              {orphans.sqlite_orphans.length === 0 ? (
                <p className="mt-1.5 text-emerald-300">No orphan Reels in SQLite.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-slate-300">
                  {orphans.sqlite_orphans.map((r) => (
                    <li key={r.shortcode} className="font-mono-num text-[11px]">
                      @{r.username} — {r.shortcode}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="font-semibold text-white">
                Google Sheets Orphan Rows:{" "}
                {orphans.google_sheets.configured
                  ? orphans.google_sheets.orphan_rows.length
                  : "Not configured"}
              </p>
              {orphans.google_sheets.error ? (
                <p className="mt-1.5 text-amber-300">{orphans.google_sheets.error}</p>
              ) : orphans.google_sheets.orphan_rows.length === 0 ? (
                <p className="mt-1.5 text-emerald-300">No orphan rows in Google Sheets.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-slate-300">
                  {orphans.google_sheets.orphan_rows.map((r) => (
                    <li
                      key={`${r.row_number}-${r.shortcode}`}
                      className="font-mono-num text-[11px]"
                    >
                      Row {r.row_number}: @{r.username} — {r.shortcode}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {confirmCleanup && orphans && (
          <div className="mt-4 rounded-xl border border-rose-500/35 bg-rose-950/40 p-4 text-xs text-rose-200">
            <p className="font-semibold text-white">
              Confirm Orphan Cleanup
            </p>
            <p className="mt-1">
              This will permanently delete {orphans.sqlite_orphan_count} orphan Reel(s) from SQLite and{" "}
              {orphans.google_sheets.orphan_rows.length} orphan row(s) from Google Sheets. Valid accounts and their Reels are not affected.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={cleaningOrphans}
                onClick={handleCleanupOrphans}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {cleaningOrphans && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm Delete Orphans
              </button>
              <button
                type="button"
                disabled={cleaningOrphans}
                onClick={() => setConfirmCleanup(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Recent Collection Jobs */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-white mb-4">
          <Activity className="h-4 w-4 text-violet-400" />
          Recent Account Collection Jobs
        </div>

        {!monitoring?.recent_jobs || monitoring.recent_jobs.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
            <Settings className="h-4 w-4" />
            <span>
              No per-account collection jobs logged yet. Add an account or click Collect on Instagram Accounts.
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {monitoring.recent_jobs.slice(0, 10).map((job) => (
              <div
                key={job.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2.5">
                  {job.status === "completed" || job.status === "no_new_reels" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle
                      className={cn(
                        "h-4 w-4 shrink-0",
                        job.status === "collecting" || job.status === "queued"
                          ? "text-blue-400"
                          : "text-amber-400"
                      )}
                    />
                  )}
                  <div>
                    <p className="font-semibold text-white">
                      @{job.username} ·{" "}
                      <span className="text-violet-300">{job.status_label}</span>{" "}
                      <span className="text-slate-400 font-normal">
                        ({job.trigger_type} · {job.reels_collected} checked, {job.new_reels_count} new)
                      </span>
                    </p>
                    {job.error_message && (
                      <p className="mt-0.5 text-[11px] text-amber-300">
                        {job.error_message}
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {formatDateTime(job.finished_at || job.started_at || job.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Runs History */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2 text-sm font-bold text-white mb-4">
          <Activity className="h-4 w-4 text-blue-400" />
          Recent Collection Runs
        </div>

        {!monitoring?.recent_runs || monitoring.recent_runs.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
            <Settings className="h-4 w-4" />
            <span>
              No API or scheduler collection runs logged yet. Trigger a collection from Instagram Accounts or start <code className="text-slate-200">python scheduler.py</code>.
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {monitoring.recent_runs.map((run) => (
              <div
                key={run.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2.5">
                  {run.status === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <AlertTriangle
                      className={cn(
                        "h-4 w-4 shrink-0",
                        run.status === "running" ? "text-blue-400" : "text-amber-400"
                      )}
                    />
                  )}
                  <div>
                    <p className="font-semibold text-white">
                      [{run.trigger_type}]{" "}
                      {run.target_username ? `@${run.target_username}` : "All active accounts"} —{" "}
                      <span className="text-violet-300">{run.reels_saved} Reels saved</span>
                    </p>
                    {run.error_message && (
                      <p className="mt-0.5 text-[11px] text-amber-300">
                        {run.error_message}
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {formatDateTime(run.finished_at || run.started_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
