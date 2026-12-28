import { CacheLookup, CacheOutcome } from "../../schemas/cache";

const LINE =
  /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (?:Cache hit for(?<partial> restore-key)?: (?<hit>.+)|(?:.+ )?[Cc]ache restored from key: (?<restored>.+)|Cache not found for input keys: (?<missed>.+)|(?<unnamed>(?:.+ )?[Cc]ache is not found))$/gm;

/**
 * Finds the cache lookups in complete lines of a job log.
 * Covers actions/cache and the setup-* actions, whose wording is not a stable interface.
 * Lines up to `after` were handled before; `last` is the newest lookup already known.
 */
export function parseCacheLookups(text: string, after = "", last?: CacheLookup) {
  const lookups: CacheLookup[] = [];
  let seenUntil = after;
  for (const { 1: at = "", groups = {} } of text.matchAll(LINE)) {
    if (at <= after) continue;
    seenUntil = at;
    const { partial, hit, restored, missed, unnamed } = groups;
    if (hit) {
      lookups.push({ key: hit, outcome: partial ? CacheOutcome.Partial : CacheOutcome.Hit });
    } else if (restored) {
      // the cache library logs its own line first, and only that one tells a restore key apart
      if ((lookups.at(-1) ?? last)?.key === restored) continue;
      lookups.push({ key: restored, outcome: CacheOutcome.Hit });
    } else if (missed) {
      // the primary key comes first, and keys cannot contain commas
      lookups.push({ key: missed.split(", ")[0] ?? missed, outcome: CacheOutcome.Miss });
    } else if (unnamed) {
      lookups.push({ key: null, outcome: CacheOutcome.Miss });
    }
  }
  return { lookups, seenUntil };
}
