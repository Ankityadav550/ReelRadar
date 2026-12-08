import { useState } from "react";
import { Film } from "lucide-react";
import { getReelThumbnailUrl } from "../../services/api";
import { cn } from "../../lib/utils";

interface ReelThumbnailProps {
  shortcode: string;
  thumbnailUrl: string | null;
  alt: string;
  className?: string;
}

export function ReelThumbnail({
  shortcode,
  thumbnailUrl,
  alt,
  className,
}: ReelThumbnailProps) {
  const [stage, setStage] = useState<"proxy" | "direct" | "fallback">(
    thumbnailUrl ? "proxy" : "fallback"
  );

  if (stage === "fallback" || !thumbnailUrl) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#0F172A] to-violet-950/50 text-slate-500",
          className
        )}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-700/60 bg-slate-800/60">
          <Film className="h-5 w-5 text-violet-400/80" />
        </div>
        <span className="mt-2 px-3 text-center text-[11px] font-medium text-slate-400">
          Preview unavailable
        </span>
      </div>
    );
  }

  const src = stage === "proxy" ? getReelThumbnailUrl(shortcode) : thumbnailUrl;

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === "proxy") {
          setStage("direct");
        } else {
          setStage("fallback");
        }
      }}
      className={cn("object-cover", className)}
    />
  );
}
