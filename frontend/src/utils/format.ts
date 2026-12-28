import { Dictionary, Locale } from "@i18n";

/** Formats a duration in the two largest units it needs. */
export function formatDuration(ms: number | null, units: Dictionary["duration"]) {
  if (ms === null) return "—";
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return units.seconds(seconds);
  if (seconds < 3600) return units.minutes(Math.floor(seconds / 60), seconds % 60);
  return units.hours(Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60);
}

export const formatPercent = (ratio: number | null) =>
  ratio === null ? "—" : `${Math.round(ratio * 1000) / 10}%`;

export const formatGigabytes = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

/** Formats a size in megabytes, or in gigabytes from one gigabyte. */
export const formatBytes = (bytes: number) =>
  bytes < 1024 ** 3 ? `${Math.round(bytes / 1024 ** 2)} MB` : formatGigabytes(bytes);

export const formatDateTime = (time: number, locale: Locale) =>
  new Date(time).toLocaleString(locale, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
