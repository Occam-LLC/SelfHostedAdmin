import { JobRecord, JobResult, RemovedRunner, Runner } from "@generated/api";
import { findRunner } from "./findRunner";
import { JobType, Period, periodStart, typeKey } from "./jobStats";
import { oneOf } from "./oneOf";

/** The conditions the job list and the insights take from the URL. Null means any. */
export interface JobFilter {
  period: Period;
  result: JobResult | null;
  runnerId: string | null;
  type: JobType | null;
}

const DEFAULT_PERIOD = Period.Week;

export function readFilter(params: URLSearchParams): JobFilter {
  const name = params.get("job");
  return {
    period: oneOf(Object.values(Period), params.get("period"), DEFAULT_PERIOD),
    result: oneOf<JobResult | "">(Object.values(JobResult), params.get("result"), "") || null,
    runnerId: params.get("runner"),
    type:
      name === null
        ? null
        : {
            repository: params.get("repository") || null,
            workflow: params.get("workflow") || null,
            name,
          },
  };
}

/** Replaces the id of a runner that has another one by now. */
export const resolveRunner = <T extends Pick<JobFilter, "runnerId">>(
  filter: T,
  runners: (Runner | RemovedRunner)[],
): T => ({
  ...filter,
  runnerId: filter.runnerId && (findRunner(runners, filter.runnerId)?.id ?? filter.runnerId),
});

/** Writes a filter as a query string, leaving out what is not narrowed. */
export function writeFilter({
  period = DEFAULT_PERIOD,
  result,
  runnerId,
  type,
}: Partial<JobFilter>) {
  const params = new URLSearchParams();
  if (period !== DEFAULT_PERIOD) params.set("period", period);
  if (result) params.set("result", result);
  if (runnerId) params.set("runner", runnerId);
  if (type) {
    if (type.repository) params.set("repository", type.repository);
    if (type.workflow) params.set("workflow", type.workflow);
    params.set("job", type.name);
  }
  return params;
}

const withQuery = (path: string, params: URLSearchParams) =>
  params.size > 0 ? `${path}?${params}` : path;

export const jobsHref = (filter: Partial<JobFilter> = {}) =>
  withQuery("/jobs", writeFilter(filter));
export const insightsHref = (filter: Partial<JobFilter> = {}) =>
  withQuery("/insights", writeFilter(filter));
export const jobHref = (jobId: string) => `/jobs/${jobId}`;
/** Ids are made for addresses. The characters that may stand there stay readable. */
export const runnerHref = (runnerId: string) =>
  `/runners/${encodeURIComponent(runnerId).replace(/%(2C|40)/g, decodeURIComponent)}`;

/** The time of the newest thing that is known about `jobs`, by the runners' own clock. */
export const lastChange = (jobs: JobRecord[]) =>
  Math.max(0, ...jobs.map((job) => Date.parse(job.completedAt ?? job.startedAt)));

/** The jobs that meet every condition. Every count on the screens is taken from this. */
export function filterJobs(
  jobs: JobRecord[],
  { period = DEFAULT_PERIOD, result, runnerId, type }: Partial<JobFilter>,
  now: number,
) {
  const from = periodStart(period, now);
  const key = type && typeKey(type);
  return jobs.filter(
    (job) =>
      Date.parse(job.startedAt) >= from &&
      (!result || job.result === result) &&
      (!runnerId || job.runnerId === runnerId) &&
      (!key || typeKey(job) === key),
  );
}

/** The jobs that met every condition at `time`, when those that ended later were still running. */
export const filterJobsAsOf = (jobs: JobRecord[], filter: Partial<JobFilter>, time: number) =>
  jobs.filter((job) => {
    const ended = job.completedAt !== null && Date.parse(job.completedAt) <= time;
    const then = job.completedAt === null || ended ? job : { ...job, result: JobResult.RUNNING };
    return Date.parse(job.startedAt) <= time && filterJobs([then], filter, time).length > 0;
  });

/** Names a job in every state it goes through. A job's id is not known from the start. */
export const jobKey = ({ runnerId, instance, startedAt }: JobRecord) =>
  JSON.stringify([runnerId, instance.name, startedAt]);

/** The jobs that `keys` name, in that order. */
export function pickJobs(jobs: JobRecord[], keys: string[]) {
  const byKey = new Map(jobs.map((job) => [jobKey(job), job]));
  return keys.flatMap((key) => byKey.get(key) ?? []);
}
