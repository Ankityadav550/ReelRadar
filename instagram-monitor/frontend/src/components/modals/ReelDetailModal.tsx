import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Heart,
  Loader2,
  MessageCircle,
  X,
} from "lucide-react";
import type { ReelItem } from "../../types";
import { api } from "../../services/api";
import { formatDateTime, formatNumber } from "../../lib/utils";
import { ReelThumbnail } from "../reels/ReelThumbnail";

interface ReelDetailModalProps {
  reel: ReelItem | null;
  onClose: () => void;
  onExportToSheets: (shortcodes: string[]) => Promise<{ ok: boolean; message: string }>;
  onCopyCaption: (text: string) => void;
}

export function ReelDetailModal({
  reel,
  onClose,
  onExportToSheets,
  onCopyCaption,
}: ReelDetailModalProps) {
  const [videoFailed, setVideoFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    setVideoFailed(false);
    setSyncFeedback(null);
  }, [reel?.shortcode]);

  if (!reel) return null;

  const igUrl = reel.reel_url || `https://www.instagram.com/reel/${reel.shortcode}/`;
  const csvUrl = api.getCsvExportUrl({ shortcodes: [reel.shortcode] });

  const handleExportSheets = async () => {
    setSending(true);
    setSyncFeedback(null);
    try {
      const outcome = await onExportToSheets([reel.shortcode]);
      setSyncFeedback(outcome);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-card relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl lg:flex-row">
        <button
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-xl border border-slate-700/70 bg-slate-900/80 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          aria-label="Close Reel detail"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Left media preview */}
        <div className="flex w-full shrink-0 flex-col items-center justify-center bg-slate-950/90 p-4 lg:w-[340px] border-b lg:border-b-0 lg:border-r border-slate-800/80">
          {reel.video_url && !videoFailed ? (
            <video
              key={reel.shortcode}
              src={reel.video_url}
              controls
              playsInline
              preload="metadata"
              onError={() => setVideoFailed(true)}
              className="max-h-[420px] w-full rounded-xl bg-black object-contain"
            />
          ) : (
            <div className="relative w-full overflow-hidden rounded-xl border border-slate-800">
              <ReelThumbnail
                shortcode={reel.shortcode}
                thumbnailUrl={reel.thumbnail_url}
                alt={`Reel ${reel.shortcode}`}
                className="aspect-[9/16] max-h-[380px] w-full"
              />
              {reel.video_url && videoFailed && (
                <div className="border-t border-amber-500/30 bg-amber-950/70 p-2.5 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  <span>
                    Direct CDN video URL expired or blocked by browser CORS. Open on Instagram to play.
                  </span>
                </div>
              )}
            </div>
          )}

          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-violet-500 hover:to-blue-500 transition-all"
          >
            <span>Open Reel on Instagram</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Right metadata */}
        <div className="flex flex-1 flex-col overflow-y-auto p-6">
          <div className="pr-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300">
                @{reel.username}
              </span>
              <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-mono-num text-slate-300">
                {reel.shortcode}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-blue-400" />
                Published: <strong className="text-slate-200">{formatDateTime(reel.published_at)}</strong>
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Heart className="h-3.5 w-3.5 text-rose-400" />
                Likes
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">
                {formatNumber(reel.likes)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <MessageCircle className="h-3.5 w-3.5 text-blue-400" />
                Comments
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">
                {formatNumber(reel.comments)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Eye className="h-3.5 w-3.5 text-violet-400" />
                Views
              </div>
              <p className="mt-1 text-lg font-bold text-white tabular-nums">
                {reel.views !== null ? formatNumber(reel.views) : "Unavailable"}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Caption
              </h3>
              {reel.caption && (
                <button
                  type="button"
                  onClick={() => onCopyCaption(reel.caption || "")}
                  className="inline-flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300"
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </button>
              )}
            </div>
            <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs leading-relaxed text-slate-200">
              {reel.caption?.trim() || "No caption text."}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2 rounded-xl border border-slate-800/80 bg-slate-900/40 p-3.5 text-xs text-slate-400 sm:grid-cols-2">
            <div>
              <span className="text-slate-500">First seen:</span>{" "}
              <span className="text-slate-200">{formatDateTime(reel.first_seen_at)}</span>
            </div>
            <div>
              <span className="text-slate-500">Last checked:</span>{" "}
              <span className="text-slate-200">{formatDateTime(reel.last_checked_at)}</span>
            </div>
            <div className="sm:col-span-2 truncate">
              <span className="text-slate-500">Video URL status:</span>{" "}
              <span className={reel.video_url ? "text-emerald-400" : "text-slate-400"}>
                {reel.video_url ? "Captured (signed CDN URLs may expire over time)" : "Not available"}
              </span>
            </div>
          </div>

          {syncFeedback && (
            <div
              className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed ${
                syncFeedback.ok
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  : "border-rose-500/35 bg-rose-500/10 text-rose-200"
              }`}
            >
              {syncFeedback.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{syncFeedback.message}</span>
            </div>
          )}

          <div className="mt-auto flex flex-wrap items-center justify-end gap-2.5 pt-5">
            <a
              href={csvUrl}
              download
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
            <button
              type="button"
              disabled={sending}
              onClick={handleExportSheets}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/35 disabled:opacity-50 transition-colors"
            >
              {sending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              Sync to Google Sheets
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
