import { findLatestWorkerLog, readLatestWorkerLog } from "../../repositories/runnerFiles";
import { createLogTail } from "./createLogTail";

/** Follows whichever job the runner started last, switching over when a new one starts. */
export function followJobLog(directory: string) {
  let workerLogName: string | undefined;
  let tail: ReturnType<typeof createLogTail> | undefined;

  return {
    /** Returns the new log text, with `jobRecordId` set when it belongs to a newly seen job. */
    async read() {
      let jobRecordId: string | undefined;
      let rest = "";
      if ((await findLatestWorkerLog(directory)) !== workerLogName) {
        const log = await readLatestWorkerLog(directory);
        // the id is missing until the worker has logged the job message
        jobRecordId = log?.text.match(/JobRunner\] Job ID ([0-9a-f-]{36})/)?.[1];
        if (log && jobRecordId) {
          rest = (await tail?.read()) ?? "";
          await tail?.close();
          workerLogName = log.name;
          tail = createLogTail(directory, jobRecordId);
        }
      }
      return { previousText: rest, jobRecordId, text: (await tail?.read()) ?? "" };
    },
    async close() {
      await tail?.close();
    },
  };
}
