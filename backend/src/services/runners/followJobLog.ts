import {
  findLatestWorkerLog,
  getWorkerLogSize,
  readLatestWorkerLog,
} from "../../repositories/runnerFiles";
import { createLogTail } from "./createLogTail";
import { parseJobRecordId } from "./parseWorkerLog";

/** Follows whichever job the runner started last, switching over when a new one starts. */
export function followJobLog(directory: string) {
  let workerLogName: string | undefined;
  // a log without a job id is megabytes long when it continues a full one, so read it only as it grows
  let examined: string | undefined;
  let tail: ReturnType<typeof createLogTail> | undefined;

  return {
    /** Returns the new log text, with `jobRecordId` set when it belongs to a newly seen job. */
    async read() {
      let jobRecordId: string | undefined;
      let rest = "";
      const latest = await findLatestWorkerLog(directory);
      const state =
        latest &&
        latest !== workerLogName &&
        `${latest} ${await getWorkerLogSize(directory, latest)}`;
      if (state && state !== examined) {
        examined = state;
        const log = await readLatestWorkerLog(directory);
        jobRecordId = log && parseJobRecordId(log.text);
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
