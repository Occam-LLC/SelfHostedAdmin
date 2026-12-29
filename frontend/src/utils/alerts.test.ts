import { expect, test } from "bun:test";
import { JobResult, RunnerStatus } from "@generated/api";
import { findAlerts } from "./alerts";

const now = Date.parse("2026-01-02T12:00:00Z");
const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

const record = (result: JobResult, minutes: number) => ({
  id: null,
  runnerId: "a",
  instance: { name: "mac-1", number: 1 },
  name: "test",
  result,
  startedAt: at(100),
  completedAt: at(100 - minutes),
  workflow: "CI",
  repository: "o/r",
  jobUrl: null,
  caches: null,
});

const instance = (status: RunnerStatus, runningFor?: number, number = 1) => ({
  directory: `/mac-${number}`,
  name: `mac-${number}`,
  number,
  version: null,
  hasHistory: true,
  firstJobAt: null,
  addedAt: at(1000),
  status,
  currentJob:
    runningFor === undefined
      ? null
      : {
          id: "job-1",
          name: "test",
          repository: "o/r",
          workflow: "CI",
          runId: 1,
          jobId: 1,
          startedAt: at(runningFor),
          currentStep: null,
          stepCount: 0,
        },
});

const runnerOf = (...instances: ReturnType<typeof instance>[]) => ({
  id: "a",
  otherIds: ["a"],
  name: "a",
  gitHubUrl: "https://github.com/o/r",
  customLabels: ["a"],
  parallelism: instances.length,
  instances,
  removedInstances: [],
});
const runner = (status: RunnerStatus, runningFor?: number) =>
  runnerOf(instance(status, runningFor));

const disk = (used: number) => ({
  hostname: "h",
  cpuCount: 1,
  loadAverage: 0,
  memoryUsedBytes: 0,
  memoryTotalBytes: 1,
  diskUsedBytes: used,
  diskTotalBytes: 100,
  uptimeSeconds: 0,
});

test("is quiet when all is well", () => {
  expect(findAlerts([runner(RunnerStatus.IDLE)], [], disk(50), now)).toEqual([]);
});

test("reports a job that runs far longer than usual", () => {
  const history = [record(JobResult.SUCCEEDED, 5)];

  expect(findAlerts([runner(RunnerStatus.BUSY, 8)], history, undefined, now)).toEqual([]);
  expect(findAlerts([runner(RunnerStatus.BUSY, 11)], history, undefined, now)).toHaveLength(1);
});

test("names a runner once, however much of its parallelism is stopped", () => {
  const partly = runnerOf(
    instance(RunnerStatus.STOPPED, undefined, 1),
    instance(RunnerStatus.BUSY, 1, 2),
    instance(RunnerStatus.STOPPED, undefined, 3),
  );
  expect(findAlerts([partly], [], disk(50), now)).toMatchObject([
    { kind: "STOPPED", runner: "a", stopped: 2, total: 3 },
  ]);
});

test("opens what each alert is about", () => {
  const history = [record(JobResult.SUCCEEDED, 5), record(JobResult.FAILED, 5)];
  const hrefs = (status: RunnerStatus, runningFor?: number) =>
    findAlerts([runner(status, runningFor)], history, disk(95), now).map((alert) => alert.href);

  expect(hrefs(RunnerStatus.STOPPED)).toEqual([
    "/machine",
    "/runners/a",
    "/jobs?period=DAY&result=FAILED",
  ]);
  expect(hrefs(RunnerStatus.BUSY, 11)).toContain("/jobs/job-1");
});

test("puts critical problems first", () => {
  const alerts = findAlerts(
    [runner(RunnerStatus.STOPPED)],
    [record(JobResult.FAILED, 1)],
    disk(95),
    now,
  );

  expect(alerts.map((alert) => alert.severity)).toEqual(["CRITICAL", "CRITICAL", "WARNING"]);
});

test("reports changes of runners that failed and runners that were not taken over", () => {
  const operation = {
    id: "1",
    kind: "ADD" as const,
    gitHubUrl: "https://github.com/o/r",
    runnerId: null,
    runnerName: "r",
    parallelism: 1,
    phase: "CHECKING" as const,
    error: null,
  };
  const unmanaged = [{ directory: "/b", name: "b", gitHubUrl: "https://github.com/o/r" }];
  const kinds = (management: Parameters<typeof findAlerts>[4]) =>
    findAlerts([], [], disk(50), now, management).map(({ kind }) => kind);

  expect(kinds({ operations: [operation], unmanaged: [] })).toEqual([]);
  const failed = { ...operation, error: { code: "FAILED" as const, detail: "" } };
  expect(kinds({ operations: [failed], unmanaged })).toEqual(["CHANGE", "UNMANAGED"]);
});
