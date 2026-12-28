import { CacheOutcome } from "@generated/api";

/** How each cache outcome is colored. */
export const cacheOutcomes = {
  HIT: { color: "ok" },
  PARTIAL: { color: "warn" },
  MISS: { color: "muted" },
} as const satisfies Record<CacheOutcome, object>;
