import { listCommandLines } from "../../gateways/processes";
import { findCacheRecord, saveCacheRecord } from "../../repositories/cacheRecords";
import { markLogComplete, saveLogBytes } from "../../repositories/jobLogs";
import { RunnerStatus } from "../../schemas/runner";
import { parseCacheLookups } from "../caches/parseCacheLookups";
import { detectStatus } from "../runners/detectStatus";
import { followJobLog } from "../runners/followJobLog";

// asking the system for its processes is slow
const WORKER_CHECK_EVERY_READS = 20;

/**
 * Records the logs of one runner's jobs and the cache lookups in them.
 * The runner deletes a job's log when the job ends, so this has to read along while it runs.
 */
export function recordJobs(directory: string) {
  const log = followJobLog(directory, saveLogBytes);
  let jobRecordId: string | undefined;
  let partialLine = "";
  let silentReads = 0;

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

  /** Records what can be told from the log. A failure must not stop the log itself. */
  async function record(text: string) {
    await take(text).catch((error: unknown) => {
      console.error(`could not record the caches of job ${jobRecordId}: ${String(error)}`);
    });
  }

  async function isOver() {
    if (await log.isOver()) return true;
    // a page that could not be uploaded stays behind when the worker is gone
    if (silentReads % WORKER_CHECK_EVERY_READS !== 0) return false;
    return detectStatus(directory, await listCommandLines()) !== RunnerStatus.Busy;
  }

  return {
    /** The job whose log is being recorded, or was last. */
    get jobRecordId() {
      return jobRecordId;
    },
    /** Takes in what was logged since the previous call. */
    async read() {
      const next = await log.read();
      await record(next.previousText);
      if (next.jobRecordId) {
        // the runner starts a job only after the one before has ended
        if (jobRecordId && next.previousPage) {
          await markLogComplete(jobRecordId, next.previousPage);
        }
        jobRecordId = next.jobRecordId;
        partialLine = "";
        silentReads = 0;
      }
      await record(next.text);

      if (!jobRecordId || !log.isFollowing()) return;
      silentReads = next.text ? 0 : silentReads + 1;
      if (silentReads > 0 && (await isOver())) {
        const { text, lastPage } = await log.finish();
        await record(text);
        if (lastPage) await markLogComplete(jobRecordId, lastPage);
      }
    },
    close: () => log.close(),
  };
}
