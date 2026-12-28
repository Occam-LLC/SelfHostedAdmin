import { findCacheRecord, saveCacheRecord } from "../../repositories/cacheRecords";
import { markLogComplete, saveLogBytes } from "../../repositories/jobLogs";
import { parseCacheLookups } from "../caches/parseCacheLookups";
import { followJobLog } from "../runners/followJobLog";

/**
 * Records the logs of one runner's jobs and the cache lookups in them.
 * The runner deletes a job's log when the job ends, so this has to read along while it runs.
 */
export function recordJobs(directory: string) {
  const log = followJobLog(directory, saveLogBytes);
  let jobRecordId: string | undefined;
  let partialLine = "";
  let isComplete = false;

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
    /** The job whose log is being recorded, or was last. */
    get jobRecordId() {
      return jobRecordId;
    },
    /** Takes in what was logged since the previous call. */
    async read() {
      // asked first, so that the read below still gets the last lines
      const isOver = !isComplete && (await log.isOver());
      const next = await log.read();
      await take(next.previousText);
      if (next.jobRecordId) {
        // the runner starts a job only after the one before has ended
        if (jobRecordId && next.previousRead) await markLogComplete(jobRecordId);
        jobRecordId = next.jobRecordId;
        partialLine = "";
        isComplete = false;
      }
      await take(next.text);
      if (jobRecordId && !next.jobRecordId && isOver) {
        await markLogComplete(jobRecordId);
        isComplete = true;
      }
    },
    close: () => log.close(),
  };
}
