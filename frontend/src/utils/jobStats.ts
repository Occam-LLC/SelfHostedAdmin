import {
  Instance,
  JobRecord,
  JobResult,
  RemovedInstance,
  RemovedRunner,
  Runner,
} from "@generated/api";

/** What makes jobs the same kind. Workflow and repository are null when their log is gone. */
export type JobType = Pick<JobRecord, "repository" | "workflow" | "name">;

export const typeKey = ({ repository, workflow, name }: JobType) =>
  JSON.stringify([repository, workflow, name]);

export const Period = { Day: "DAY", Week: "WEEK", Month: "MONTH" } as const;
export type Period = (typeof Period)[keyof typeof Period];

const HOUR = 3_600_000;

export const periods = {
  DAY: { bucketMs: HOUR, buckets: 24 },
  WEEK: { bucketMs: 24 * HOUR, buckets: 7 },
  MONTH: { bucketMs: 24 * HOUR, buckets: 30 },
} as const satisfies Record<Period, object>;

export const periodStart = (period: Period, now: number) =>
  now - periods[period].bucketMs * periods[period].buckets;

export const durationOf = (job: JobRecord, now: number) =>
  Math.max(0, (job.completedAt ? Date.parse(job.completedAt) : now) - Date.parse(job.startedAt));

export function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Totals over a set of jobs. Rates count only jobs that ended in success or failure. */
export function summarize(jobs: JobRecord[], now: number) {
  const count = (result: JobResult) => jobs.filter((job) => job.result === result).length;
  const succeeded = count(JobResult.SUCCEEDED);
  const failed = count(JobResult.FAILED);
  const durations = jobs.filter((job) => job.completedAt).map((job) => durationOf(job, now));
  return {
    total: jobs.length,
    succeeded,
    failed,
    canceled: count(JobResult.CANCELED),
    successRate: succeeded + failed ? succeeded / (succeeded + failed) : null,
    totalMs: durations.reduce((sum, value) => sum + value, 0),
    medianMs: median(durations),
    maxMs: durations.length ? Math.max(...durations) : null,
  };
}

/** When something that takes one job at a time was on this machine. */
export type RunnerPresence = Pick<Instance, "firstJobAt" | "addedAt"> &
  Partial<Pick<RemovedInstance, "removedAt">>;

/** Everything that took jobs for the given runners, now or before. */
export const presenceOf = (runners: (Runner | RemovedRunner)[]): RunnerPresence[] =>
  runners.flatMap((runner) => [
    ...("instances" in runner ? runner.instances : []),
    ...runner.removedInstances,
  ]);

/**
 * The share of time the runners were running jobs.
 * Measured from the first job the runners ever recorded when that is within the period.
 * Parallelism counts only while it is there, so that more of it does not change the past.
 */
export function utilization(
  jobs: JobRecord[],
  runners: RunnerPresence[],
  from: number,
  now: number,
) {
  const first = runners.flatMap(({ firstJobAt }) => (firstJobAt ? Date.parse(firstJobAt) : []));
  if (first.length === 0) return null;
  const since = Math.max(from, Math.min(...first));
  const busy = jobs
    .filter((job) => job.completedAt || job.result === JobResult.RUNNING)
    .reduce((sum, job) => sum + durationOf(job, now), 0);
  const present = runners.reduce((sum, { firstJobAt, addedAt, removedAt }) => {
    // one that was registered again has jobs from before
    const added = Math.min(Date.parse(addedAt), firstJobAt ? Date.parse(firstJobAt) : Infinity);
    const end = removedAt ? Date.parse(removedAt) : now;
    return sum + Math.max(0, end - Math.max(since, added));
  }, 0);
  return Math.min(1, busy / Math.max(1, present));
}

/**
 * Job counts per hour or day, oldest first, ending with the one that holds `now`.
 * The first one is cut where the period starts, so that the counts add up to the jobs in it.
 */
export function bucketJobs(jobs: JobRecord[], period: Period, now: number) {
  const byHour = periods[period].bucketMs === HOUR;
  const from = periodStart(period, now);
  // align to the reader's own hours and days, which daylight saving can stretch
  const start = new Date(from);
  start.setMinutes(0, 0, 0);
  if (!byHour) start.setHours(0);
  const starts: number[] = [];
  while (start.getTime() <= now) {
    starts.push(start.getTime());
    if (byHour) start.setTime(start.getTime() + HOUR);
    else {
      start.setDate(start.getDate() + 1);
      // some days have no midnight, and the next one must not inherit that
      start.setHours(0, 0, 0, 0);
    }
  }

  return starts.map((at, index) => {
    const end = starts[index + 1] ?? Infinity;
    const within = jobs.filter((job) => {
      const time = Date.parse(job.startedAt);
      return time >= Math.max(at, from) && time < end;
    });
    const { succeeded, failed, total } = summarize(within, now);
    // a day or an hour keeps its start, also while the beginning of the period moves through it
    return { start: at, succeeded, failed, other: total - succeeded - failed };
  });
}

/** Totals per kind of job, the most time consuming first. */
export function groupByType(jobs: JobRecord[], now: number) {
  const groups = Map.groupBy(jobs, (job) => typeKey(job));
  return [...groups]
    .map(([key, items]) => ({
      key,
      name: items[0]!.name,
      workflow: items[0]!.workflow,
      repository: items[0]!.repository,
      ...summarize(items, now),
    }))
    .sort((a, b) => b.totalMs - a.totalMs);
}

/** The median time of the successful runs of the same job, or null without one. */
export function usualDuration(jobs: JobRecord[], job: JobType, now: number) {
  const key = typeKey(job);
  return median(
    jobs
      .filter((item) => item.completedAt && item.result === JobResult.SUCCEEDED)
      .filter((item) => typeKey(item) === key)
      .map((item) => durationOf(item, now)),
  );
}

/** Job counts for each hour of the reader's day. */
export function jobsByHour(jobs: JobRecord[], now: number) {
  const hours = Map.groupBy(jobs, (job) => new Date(job.startedAt).getHours());
  return Array.from({ length: 24 }, (_, hour) => {
    const { succeeded, failed, total } = summarize(hours.get(hour) ?? [], now);
    return { hour, succeeded, failed, other: total - succeeded - failed };
  });
}
