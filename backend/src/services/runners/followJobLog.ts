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
     * `previousRead` tells whether the job before it had its log read, now to the end.
     */
    async read() {
      let jobRecordId: string | undefined;
      let rest = "";
      let previousRead = false;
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
          previousRead = tail?.hasPages() ?? false;
          await tail?.close();
          workerLogName = latest.name;
          const id = jobRecordId;
          tail = createLogTail(() => findLogPages(directory, id), {
            onBytes: async (...bytes) => onBytes?.(id, ...bytes),
          });
        }
      }
      const text = (await tail?.read()) ?? "";
      return { previousText: rest, previousRead, jobRecordId, text };
    },
    /** Whether the runner has deleted the log it was following, after which nothing is added. */
    isOver: async () => (await tail?.isOver()) ?? false,
    async close() {
      await tail?.close();
    },
  };
}
