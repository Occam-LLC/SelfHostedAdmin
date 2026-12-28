import { basename } from "node:path";
import { findCacheRecord } from "../../repositories/cacheRecords";
import { readSavedLogState } from "../../repositories/jobLogs";
import { findLatestWorkerLog, listWorkerLogs, readWorkerLog } from "../../repositories/runnerFiles";
import { JobDetailResponse, JobResult } from "../../schemas/job";
import { RunnerStatus, StepResult } from "../../schemas/runner";
import { detectStatus } from "../runners/detectStatus";
import { parseSteps } from "../runners/parseSteps";
import { describeWorkerLog, MATCH_TOLERANCE_MS, readJobHistory, jobUrlOf } from "./readJobHistory";

// the end of the log is noticed a moment after the job
const LOG_END_TOLERANCE_MS = 10_000;

/** Returns one job of a runner with its steps, or undefined when the runner has no log of it. */
export async function readJobDetail(
  directory: string,
  jobId: string,
  commandLines: string[],
): Promise<JobDetailResponse | undefined> {
  const logs = (await listWorkerLogs(directory)).reverse();
  for (const log of logs) {
    const job = await describeWorkerLog(directory, log);
    if (!job || job.id !== jobId) continue;

    const busy = detectStatus(directory, commandLines) === RunnerStatus.Busy;
    const running = busy && log === logs[0];
    const since = Date.parse(job.startedAt) - MATCH_TOLERANCE_MS;
    const [history, text, caches, saved] = await Promise.all([
      readJobHistory(directory, since, busy),
      readWorkerLog(directory, log),
      findCacheRecord(jobId),
      readSavedLogState(jobId),
    ]);
    // missing on Linux, where the service writes no log file
    const record = history.find((item) => item.id === jobId);
    return {
      id: jobId,
      runnerId: basename(directory),
      name: job.name,
      workflow: job.workflow,
      repository: job.repository,
      jobUrl: jobUrlOf(job),
      // the list shows the start from the service log, so prefer the same one
      startedAt: record?.startedAt ?? job.startedAt,
      result: record?.result ?? (running ? JobResult.Running : JobResult.Unknown),
      completedAt: record?.completedAt ?? null,
      steps: parseSteps(text).map((step) =>
        // the job was cut off during this step
        step.result === StepResult.Running && !running
          ? { ...step, result: StepResult.Unknown }
          : step,
      ),
      caches: caches?.lookups ?? null,
      hasLog: saved !== undefined,
      logIncomplete:
        saved !== undefined &&
        (saved.hasGap ||
          (!running &&
            !saved.reachesEnd &&
            Date.now() -
              Date.parse(record?.completedAt ?? new Date(saved.writtenAt).toISOString()) >
              LOG_END_TOLERANCE_MS)),
    };
  }
  return undefined;
}

/** Whether a runner is running this job right now. */
export async function isJobRunning(directories: string[], jobId: string, commandLines: string[]) {
  const current = await Promise.all(
    directories
      .filter((directory) => detectStatus(directory, commandLines) === RunnerStatus.Busy)
      .map(async (directory) => {
        const log = await findLatestWorkerLog(directory);
        return log && (await describeWorkerLog(directory, log))?.id;
      }),
  );
  return current.includes(jobId);
}
