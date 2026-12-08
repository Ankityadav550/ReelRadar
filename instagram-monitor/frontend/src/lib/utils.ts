import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "Unavailable";
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return value.toString();
}

const APP_TIMEZONE = "Asia/Kolkata";

function parseIsoTimestamp(isoString: string): Date {
  const normalized = isoString.includes(" ") && !isoString.includes("T")
    ? isoString.replace(" ", "T")
    : isoString;
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  return new Date(hasTimezone ? normalized : `${normalized}Z`);
}

export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return "Never";
  const parsed = parseIsoTimestamp(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: APP_TIMEZONE,
  }).format(parsed);
}

export function formatShortDate(isoString: string | null | undefined): string {
  if (!isoString) return "Unknown";
  const parsed = parseIsoTimestamp(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString.slice(0, 10);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: APP_TIMEZONE,
  }).format(parsed);
}

const RESERVED_PATHS = new Set([
  "reel",
  "reels",
  "p",
  "tv",
  "stories",
  "explore",
  "accounts",
  "direct",
  "about",
  "legal",
  "privacy",
  "terms",
  "developer",
  "directory",
]);

export function extractInstagramUsername(input: string): {
  username: string | null;
  error: string | null;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { username: null, error: "Enter an Instagram profile URL or username." };
  }

  let candidate = "";

  if (trimmed.toLowerCase().includes("instagram.com")) {
    try {
      const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const url = new URL(withScheme);
      if (!url.hostname.toLowerCase().includes("instagram.com")) {
        return { username: null, error: "URL must be from instagram.com." };
      }
      const segments = url.pathname.split("/").filter(Boolean);
      if (segments.length === 0) {
        return { username: null, error: "Instagram URL must include a username." };
      }
      candidate = segments[0].replace(/^@/, "").toLowerCase();
      if (RESERVED_PATHS.has(candidate)) {
        return {
          username: null,
          error: `That URL points to '/${candidate}/' rather than an Instagram profile.`,
        };
      }
    } catch {
      return { username: null, error: "Invalid Instagram URL format." };
    }
  } else {
    if (trimmed.includes("/") || /^https?:\/\//i.test(trimmed)) {
      return {
        username: null,
        error: "Please enter a valid Instagram username or instagram.com profile URL.",
      };
    }
    candidate = trimmed.replace(/^@/, "").toLowerCase();
  }

  if (!/^[a-z0-9._]{1,30}$/.test(candidate)) {
    return {
      username: null,
      error: "Username may only contain letters, numbers, periods, and underscores (1–30 chars).",
    };
  }

  if (candidate.startsWith(".") || candidate.endsWith(".") || candidate.includes("..")) {
    return { username: null, error: "Invalid Instagram username format." };
  }

  return { username: candidate, error: null };
}
