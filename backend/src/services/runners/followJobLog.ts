import {
  findLatestWorkerLog,
  findLogPages,
  getWorkerLogSize,
  readWorkerLog,
} from "../../repositories/runnerFiles";
import { createLogTail, LogBytesHandler } from "./createLogTail";
import { parseJobRecordId } from "./parseWorkerLog";

/**
 * Follows whichever job the runner started last, switching over when a new one starts.
 * `onBytes` receives the raw log of each job.
 */
export function followJobLog(
  directory: string,
  onBytes?: (jobRecordId: string, ...bytes: Parameters<LogBytesHandler>) => Promise<void>,
) {
  let workerLogName: string | undefined;
  // the job id is missing until the worker has logged the job message, so read again as the log grows
  let examined: string | undefined;
  let tail: ReturnType<typeof createLogTail> | undefined;

  return {
    /**
     * Returns the new log text, with `jobRecordId` set when it belongs to a newly seen job.
     * `previousPage` is then the page in which the log of the job before it ended, if it was read.
     */
    async read() {
      let jobRecordId: string | undefined;
      let rest = "";
      let previousPage: string | undefined;
      const latest = await findLatestWorkerLog(directory);
      const state =
        latest &&
        latest.name !== workerLogName &&
        `${latest.name} ${await getWorkerLogSize(directory, latest.name)}`;
      if (latest && state && state !== examined) {
        examined = state;
        jobRecordId = parseJobRecordId(await readWorkerLog(directory, latest));
        if (jobRecordId) {
          rest = (await tail?.read()) ?? "";
          previousPage = tail?.lastPage();
          await tail?.close();
          workerLogName = latest.name;
          const id = jobRecordId;
          tail = createLogTail(() => findLogPages(directory, id), {
            onBytes: async (...bytes) => onBytes?.(id, ...bytes),
          });
        }
      }
      const text = (await tail?.read()) ?? "";
      return { previousText: rest, previousPage, jobRecordId, text };
    },
    /** Whether the runner has deleted the log it was following, after which nothing is added. */
    isOver: async () => (await tail?.isOver()) ?? false,
    isFollowing: () => tail?.lastPage() !== undefined,
    /**
     * Reads what is left of the current job and stops following it.
     * Open files would keep the deleted pages on the disk.
     */
    async finish() {
      const text = (await tail?.read()) ?? "";
      const lastPage = tail?.lastPage();
      await tail?.close();
      tail = undefined;
      return { text, lastPage };
    },
    async close() {
      await tail?.close();
    },
  };
}
