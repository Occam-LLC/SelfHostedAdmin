import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { findCacheRecord } from "../../repositories/cacheRecords";
import { listWorkerLogs, readServiceLog } from "../../repositories/runnerFiles";
import { JobRecordResponse, JobResult } from "../../schemas/job";
import { parseWorkerLog } from "../runners/parseWorkerLog";
import { parseServiceLog } from "./parseServiceLog";

const MATCH_TOLERANCE_MS = 30_000;

// worker logs are megabytes each and the job they describe never changes
const described = new Map<string, NonNullable<ReturnType<typeof parseWorkerLog>>>();

async function describeWorkerLog(directory: string, name: string) {
  const path = join(directory, "_diag", name);
  const cached = described.get(path);
  if (cached) return cached;
  const job = parseWorkerLog(name, await readFile(path, "utf8"));
  // the id is logged after the rest, so a job without one is still starting
  if (job?.recordId) described.set(path, job);
  return job;
}

/** Returns the jobs a runner started since `since`, with workflow details where a worker log remains. */
export async function readJobHistory(directory: string, since: number, busy: boolean) {
  const jobs = parseServiceLog(await readServiceLog(directory)).filter(
    (job) => Date.parse(job.startedAt) >= since,
  );
  const logs = (await listWorkerLogs(directory)).map((name) => {
    const [, date, time] = name.match(/^Worker_(\d{8})-(\d{6})-utc\.log$/) ?? [];
    const iso = `${date}T${time}`.replace(
      /(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/,
      "$1-$2-$3T$4:$5:$6Z",
    );
    return { name, startedAt: Date.parse(iso) };
  });

  return Promise.all(
    jobs.map(async (job, index): Promise<JobRecordResponse> => {
      const log = logs.find(
        (item) => Math.abs(item.startedAt - Date.parse(job.startedAt)) <= MATCH_TOLERANCE_MS,
      );
      const details = log ? await describeWorkerLog(directory, log.name) : undefined;
      const record = details?.recordId ? await findCacheRecord(details.recordId) : undefined;
      // without a live worker, an unfinished job was cut off
      const stillRunning = busy && index === jobs.length - 1;
      return {
        ...job,
        result: job.result === JobResult.Running && !stillRunning ? JobResult.Unknown : job.result,
        runnerId: basename(directory),
        workflow: details?.workflow ?? null,
        repository: details?.repository ?? null,
        runUrl: details
          ? `https://github.com/${details.repository}/actions/runs/${details.runId}`
          : null,
        caches: record?.lookups ?? null,
      };
    }),
  );
}
