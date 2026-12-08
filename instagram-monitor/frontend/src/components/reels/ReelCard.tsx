import {
  Check,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  Play,
  Video,
} from "lucide-react";
import type { ReelItem } from "../../types";
import { cn, formatCompactNumber, formatShortDate } from "../../lib/utils";
import { ReelThumbnail } from "./ReelThumbnail";

interface ReelCardProps {
  reel: ReelItem;
  selected: boolean;
  onToggleSelect: (shortcode: string) => void;
  onOpenDetail: (reel: ReelItem) => void;
  viewMode?: "grid" | "list";
}

export function ReelCard({
  reel,
  selected,
  onToggleSelect,
  onOpenDetail,
  viewMode = "grid",
}: ReelCardProps) {
  const igUrl = reel.reel_url || `https://www.instagram.com/reel/${reel.shortcode}/`;

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "glass-card group flex flex-col sm:flex-row items-stretch sm:items-center gap-4 rounded-2xl p-3.5 transition-all hover:border-violet-500/40",
          selected && "border-violet-500/70 bg-violet-950/20"
        )}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(reel.shortcode);
            }}
            aria-label={`Select reel ${reel.shortcode}`}
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
              selected
                ? "border-violet-500 bg-violet-600 text-white"
                : "border-slate-600 bg-slate-900/70 hover:border-violet-400"
            )}
          >
            {selected && <Check className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => onOpenDetail(reel)}
            className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-800"
          >
            <ReelThumbnail
              shortcode={reel.shortcode}
              thumbnailUrl={reel.thumbnail_url}
              alt={`Reel by @${reel.username}`}
              className="h-full w-full"
            />
          </button>
        </div>

        <div
          onClick={() => onOpenDetail(reel)}
          className="min-w-0 flex-1 cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">
              @{reel.username}
            </span>
            <span className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] font-mono-num text-slate-400">
              {reel.shortcode}
            </span>
            <span className="text-xs text-slate-400">
              {formatShortDate(reel.published_at)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-slate-300 leading-relaxed">
            {reel.caption?.trim() || "No caption available."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-5 text-xs">
          <div className="flex items-center gap-1.5 text-rose-300 tabular-nums">
            <Heart className="h-3.5 w-3.5 text-rose-400" />
            <span>{formatCompactNumber(reel.likes)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-blue-300 tabular-nums">
            <MessageCircle className="h-3.5 w-3.5 text-blue-400" />
            <span>{formatCompactNumber(reel.comments)}</span>
          </div>
          <div
            className="flex items-center gap-1.5 text-slate-300 tabular-nums"
            title={reel.views === null ? "View count not provided by Instagram" : undefined}
          >
            <Eye className="h-3.5 w-3.5 text-violet-400" />
            <span>{reel.views !== null ? formatCompactNumber(reel.views) : "N/A"}</span>
          </div>
          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-violet-500/50 hover:text-white transition-colors"
          >
            <span>Open</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "glass-card group flex flex-col overflow-hidden rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/45",
        selected && "ring-2 ring-violet-500/80 border-violet-500/60"
      )}
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-slate-950">
        <button
          type="button"
          onClick={() => onOpenDetail(reel)}
          className="block h-full w-full text-left"
        >
          <ReelThumbnail
            shortcode={reel.shortcode}
            thumbnailUrl={reel.thumbnail_url}
            alt={`Reel ${reel.shortcode} by @${reel.username}`}
            className="h-full w-full transition-transform duration-300 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060A13] via-transparent to-black/45" />
        </button>

        {/* Top controls overlay */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(reel.shortcode);
            }}
            aria-label={`Select reel ${reel.shortcode}`}
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded-lg border backdrop-blur-md transition-all",
              selected
                ? "border-violet-400 bg-violet-600 text-white shadow-lg shadow-violet-600/30"
                : "border-white/25 bg-black/45 text-transparent hover:border-violet-400"
            )}
          >
            <Check className="h-3.5 w-3.5" />
          </button>

          <div className="flex items-center gap-1.5">
            {reel.video_url && (
              <span
                title="Video URL collected"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-md"
              >
                <Video className="h-3 w-3 text-violet-300" />
                Reel
              </span>
            )}
          </div>
        </div>

        {/* Play indicator on hover */}
        <button
          type="button"
          onClick={() => onOpenDetail(reel)}
          aria-label="Inspect Reel details"
          className="absolute inset-0 m-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100"
        >
          <Play className="h-4 w-4 fill-white ml-0.5" />
        </button>

        {/* Bottom media badge */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
          <span className="truncate rounded-full border border-white/10 bg-black/60 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-md">
            @{reel.username}
          </span>
          <span className="shrink-0 rounded-full border border-white/10 bg-black/60 px-2 py-0.5 text-[11px] text-slate-300 backdrop-blur-md">
            {formatShortDate(reel.published_at)}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <button
          type="button"
          onClick={() => onOpenDetail(reel)}
          className="text-left"
        >
          <p className="line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-slate-300 hover:text-white transition-colors">
            {reel.caption?.trim() || "No caption provided for this Reel."}
          </p>
        </button>

        <div className="mt-3.5 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800/80 bg-slate-900/60 p-2 text-center">
          <div className="px-1">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <Heart className="h-3 w-3 text-rose-400" />
              <span>Likes</span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-white tabular-nums">
              {formatCompactNumber(reel.likes)}
            </p>
          </div>
          <div className="border-x border-slate-800/80 px-1">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <MessageCircle className="h-3 w-3 text-blue-400" />
              <span>Comments</span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-white tabular-nums">
              {formatCompactNumber(reel.comments)}
            </p>
          </div>
          <div
            className="px-1"
            title={
              reel.views === null
                ? "Instagram did not provide view counts for this Reel"
                : `${reel.views.toLocaleString()} views`
            }
          >
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <Eye className="h-3 w-3 text-violet-400" />
              <span>Views</span>
            </div>
            <p className="mt-0.5 text-xs font-semibold text-slate-200 tabular-nums">
              {reel.views !== null ? formatCompactNumber(reel.views) : "N/A"}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenDetail(reel)}
            className="flex-1 rounded-lg border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-violet-500/50 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Inspect
          </button>
          <a
            href={igUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/20 hover:text-white transition-colors"
          >
            <span>Instagram</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
