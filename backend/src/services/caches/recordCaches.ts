import { findCacheRecord, saveCacheRecord } from "../../repositories/cacheRecords";
import { followJobLog } from "../runners/followJobLog";
import { parseCacheLookups } from "./parseCacheLookups";

/**
 * Records the cache lookups of one runner's jobs.
 * The runner deletes a job's log when the job ends, so this has to read along while it runs.
 */
export function recordCaches(directory: string) {
  const log = followJobLog(directory);
  let jobRecordId: string | undefined;
  let partialLine = "";

  async function take(text: string) {
    if (!jobRecordId || !text) return;
    const complete = (partialLine + text).lastIndexOf("\n") + 1;
    const lines = (partialLine + text).slice(0, complete);
    partialLine = (partialLine + text).slice(complete);

    const known = await findCacheRecord(jobRecordId);
    const { lookups, seenUntil } = parseCacheLookups(
      lines,
      known?.seenUntil,
      known?.lookups.at(-1),
    );
    // a job without lookups is recorded too, to tell "none" from "not seen"
    if (known && seenUntil === known.seenUntil) return;
    await saveCacheRecord(jobRecordId, {
      recordedAt: known?.recordedAt ?? Date.now(),
      seenUntil,
      lookups: [...(known?.lookups ?? []), ...lookups],
    });
  }

  return {
    /** Takes in what was logged since the previous call. */
    async read() {
      const next = await log.read();
      await take(next.previousText);
      if (next.jobRecordId) {
        jobRecordId = next.jobRecordId;
        partialLine = "";
      }
      await take(next.text);
    },
    close: () => log.close(),
  };
}
