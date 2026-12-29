import { join } from "node:path";
import { findCacheRecord } from "../../repositories/cacheRecords";
import {
  listWorkerLogs,
  readServiceLog,
  readWorkerLog,
  WorkerLog,
} from "../../repositories/runnerFiles";
import { JobRecordResponse, JobResult } from "../../schemas/job";
import { Job } from "../../schemas/runner";
import { parseWorkerLog } from "../runners/parseWorkerLog";
import { parseServiceLog } from "./parseServiceLog";

/** A job without the runner it belongs to, which only the caller knows. */
export type InstanceJob = Omit<JobRecordResponse, "runnerId" | "instance">;

export const MATCH_TOLERANCE_MS = 30_000;

// worker logs are megabytes each and the job they describe never changes
const described = new Map<string, ReturnType<typeof parseWorkerLog>>();

export const jobUrlOf = ({
  repository,
  runId,
  jobId,
}: Pick<Job, "repository" | "runId" | "jobId">) =>
  `https://github.com/${repository}/actions/runs/${runId}/job/${jobId}`;

/** Returns the job of a worker log, parsed once per job. Its current step may be out of date. */
export async function describeWorkerLog(directory: string, log: WorkerLog) {
  const path = join(directory, "_diag", log.name);
  // the id is logged after the rest, so a job without one is still starting, unless the log is old
  const complete = Date.now() - workerLogStart(log.name) > MATCH_TOLERANCE_MS;
  if (described.has(path)) return described.get(path);
  const job = parseWorkerLog(log.name, await readWorkerLog(directory, log));
  if (job?.id || complete) described.set(path, job);
  return job;
}

/** Returns when a worker log was started, or NaN when its name says nothing. */
function workerLogStart(name: string) {
  const [, date, time] = name.match(/^Worker_(\d{8})-(\d{6})-utc\.log$/) ?? [];
  return Date.parse(
    `${date}T${time}`.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/, "$1-$2-$3T$4:$5:$6Z"),
  );
}

/** Finds the worker log of a job the service log names, by start time and then by name. */
async function findDetails(
  directory: string,
  logs: { log: WorkerLog; startedAt: number }[],
  job: { name: string; startedAt: string },
) {
  const distance = (startedAt: number) => Math.abs(startedAt - Date.parse(job.startedAt));
  const near = logs
    .filter(({ startedAt }) => distance(startedAt) <= MATCH_TOLERANCE_MS)
    .sort((a, b) => distance(a.startedAt) - distance(b.startedAt));
  const candidates = await Promise.all(near.map(({ log }) => describeWorkerLog(directory, log)));
  // short jobs can follow each other within the tolerance
  const index = candidates.findIndex((item) => item?.name === job.name);
  return { log: near[index]?.log, details: candidates[index] };
}

/** Returns the jobs a runner started since `since`, with workflow details where a worker log remains. */
export async function readJobHistory(directory: string, since: number, busy: boolean) {
  const jobs = parseServiceLog(await readServiceLog(directory)).filter(
    (job) => Date.parse(job.startedAt) >= since,
  );
  const logs = (await listWorkerLogs(directory)).map((log) => ({
    log,
    startedAt: workerLogStart(log.name),
  }));

  // a job whose log is not there yet must not get the log of the one before it
  const taken = new Set<WorkerLog>();
  const matches: Awaited<ReturnType<typeof findDetails>>["details"][] = [];
  for (const job of jobs) {
    const free = logs.filter(({ log }) => !taken.has(log));
    const { log, details } = await findDetails(directory, free, job);
    if (log) taken.add(log);
    matches.push(details);
  }

  return Promise.all(
    jobs.map(async (job, index): Promise<InstanceJob> => {
      const details = matches[index];
      const record = details?.id ? await findCacheRecord(details.id) : undefined;
      // without a live worker, an unfinished job was cut off
      const stillRunning = busy && index === jobs.length - 1;
      return {
        ...job,
        result: job.result === JobResult.Running && !stillRunning ? JobResult.Unknown : job.result,
        id: details?.id ?? null,
        workflow: details?.workflow ?? null,
        repository: details?.repository ?? null,
        jobUrl: details ? jobUrlOf(details) : null,
        caches: record?.lookups ?? null,
      };
    }),
  );
}
