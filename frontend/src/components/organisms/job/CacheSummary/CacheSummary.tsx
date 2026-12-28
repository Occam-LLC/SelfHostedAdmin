import { CacheLookup, CacheOutcome } from "@generated/api";
import { useI18n } from "@i18n";

interface CacheSummaryProps {
  /** Null when nothing was recorded for the job. */
  caches: CacheLookup[] | null;
}

/** How many of a job's caches were found, with the keys on hover. */
export function CacheSummary({ caches }: CacheSummaryProps) {
  const { t } = useI18n();
  if (!caches) return "—";
  if (caches.length === 0) return t.cache.unused;
  const misses = caches.filter((cache) => cache.outcome === CacheOutcome.MISS).length;
  return (
    <span
      title={caches
        .map((cache) => `${t.cache.outcome[cache.outcome]}  ${cache.key ?? t.cache.unnamed}`)
        .join("\n")}
    >
      {t.cache.summary(caches.length - misses, misses)}
    </span>
  );
}
