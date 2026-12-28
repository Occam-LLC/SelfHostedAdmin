import { Job, JobRecord, JobResult } from "@generated/api";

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

/**
 * The share of time the runners were running jobs.
 * Measured from the first recorded job when the history is shorter than the period.
 */
export function utilization(jobs: JobRecord[], runners: number, from: number, now: number) {
  if (jobs.length === 0 || runners === 0) return null;
  const since = Math.max(from, Math.min(...jobs.map((job) => Date.parse(job.startedAt))));
  const busy = jobs
    .filter((job) => job.completedAt || job.result === JobResult.RUNNING)
    .reduce((sum, job) => sum + durationOf(job, now), 0);
  return Math.min(1, busy / Math.max(1, (now - since) * runners));
}

/** Job counts per hour or day, oldest first, ending with the bucket that holds `now`. */
export function bucketJobs(jobs: JobRecord[], period: Period, now: number) {
  const { bucketMs, buckets } = periods[period];
  const current = new Date(now);
  // align to the reader's own hours and days
  current.setMinutes(0, 0, 0);
  if (bucketMs > HOUR) current.setHours(0);
  const first = current.getTime() - bucketMs * (buckets - 1);

  return Array.from({ length: buckets }, (_, index) => {
    const start = first + index * bucketMs;
    const within = jobs.filter((job) => {
      const at = Date.parse(job.startedAt);
      return at >= start && at < start + bucketMs;
    });
    const { succeeded, failed, total } = summarize(within, now);
    return { start, succeeded, failed, other: total - succeeded - failed };
  });
}

/** Totals per kind of job, the most time consuming first. */
export function groupByType(jobs: JobRecord[], now: number) {
  const groups = Map.groupBy(jobs, (job) =>
    JSON.stringify([job.repository, job.workflow, job.name]),
  );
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
export function usualDuration(jobs: JobRecord[], job: NonNullable<Job>, now: number) {
  const same = new Set([JSON.stringify([job.repository, job.workflow, job.name])]);
  return median(
    jobs
      .filter((item) => item.completedAt && item.result === JobResult.SUCCEEDED)
      .filter((item) => same.has(JSON.stringify([item.repository, item.workflow, item.name])))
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
