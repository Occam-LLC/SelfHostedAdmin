import {
  JobRecord,
  JobResult,
  Runner,
  RunnerManagement,
  RunnerStatus,
  System,
} from "@generated/api";
import { countInstances } from "./instances";
import { filterJobs, jobHref, jobsHref, runnerHref } from "./jobFilter";
import { Period, usualDuration } from "./jobStats";

export const AlertKind = {
  Stopped: "STOPPED",
  Slow: "SLOW",
  Failures: "FAILURES",
  Disk: "DISK",
  Change: "CHANGE",
  Unmanaged: "UNMANAGED",
} as const;

/** What is wrong, with the values its message needs. */
export type Alert = { key: string; severity: Severity; href: string } & (
  | { kind: typeof AlertKind.Stopped; runner: string; stopped: number; total: number }
  | { kind: typeof AlertKind.Slow; job: string; usualMs: number }
  | { kind: typeof AlertKind.Failures; count: number }
  | { kind: typeof AlertKind.Disk }
  | { kind: typeof AlertKind.Change }
  | { kind: typeof AlertKind.Unmanaged }
);

export const Severity = { Critical: "CRITICAL", Warning: "WARNING" } as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

// a short job that doubles is noise, not a hang
const SLOW_MARGIN_MS = 60_000;
const DISK_LIMIT = 0.9;

/** What the owner of the machine should look at now, most severe first. */
export function findAlerts(
  runners: Runner[],
  jobs: JobRecord[],
  system: System | undefined,
  now: number,
  management?: Pick<RunnerManagement, "operations" | "unmanaged">,
) {
  const alerts: Alert[] = [];
  if (system && system.diskUsedBytes / system.diskTotalBytes > DISK_LIMIT) {
    alerts.push({
      key: "disk",
      severity: Severity.Critical,
      href: "/machine",
      kind: AlertKind.Disk,
    });
  }
  if (management?.operations.some(({ error }) => error)) {
    alerts.push({
      key: "change",
      severity: Severity.Critical,
      href: "/runners",
      kind: AlertKind.Change,
    });
  }
  if (management?.unmanaged.length) {
    alerts.push({
      key: "unmanaged",
      severity: Severity.Critical,
      href: "/runners",
      kind: AlertKind.Unmanaged,
    });
  }

  for (const runner of runners) {
    const href = runnerHref(runner.id);
    const stopped = countInstances(runner, RunnerStatus.STOPPED);
    if (stopped > 0) {
      alerts.push({
        key: runner.id,
        severity: Severity.Critical,
        href,
        kind: AlertKind.Stopped,
        runner: runner.name,
        stopped,
        total: runner.instances.length,
      });
    }
    for (const { directory, currentJob: job } of runner.instances) {
      if (!job) continue;
      const usualMs = usualDuration(jobs, job, now);
      const elapsed = now - Date.parse(job.startedAt);
      if (usualMs !== null && elapsed > usualMs * 2 && elapsed > usualMs + SLOW_MARGIN_MS) {
        alerts.push({
          key: `slow ${directory}`,
          severity: Severity.Warning,
          href: job.id ? jobHref(job.id) : href,
          kind: AlertKind.Slow,
          job: `${job.workflow} / ${job.name}`,
          usualMs,
        });
      }
    }
  }
  const failures = { period: Period.Day, result: JobResult.FAILED };
  const count = filterJobs(jobs, failures, now).length;
  if (count) {
    alerts.push({
      key: "failures",
      severity: Severity.Warning,
      href: jobsHref(failures),
      kind: AlertKind.Failures,
      count,
    });
  }
  const rank = ({ severity }: Alert) => (severity === Severity.Critical ? 0 : 1);
  return alerts.sort((a, b) => rank(a) - rank(b));
}
