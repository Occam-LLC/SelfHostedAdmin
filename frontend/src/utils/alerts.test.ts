import { expect, test } from "bun:test";
import { JobResult, RunnerStatus } from "@generated/api";
import { findAlerts } from "./alerts";

const now = Date.parse("2026-01-02T12:00:00Z");
const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

const record = (result: JobResult, minutes: number) => ({
  runnerId: "a",
  name: "test",
  result,
  startedAt: at(100),
  completedAt: at(100 - minutes),
  workflow: "CI",
  repository: "o/r",
  runUrl: null,
  caches: null,
});

const runner = (status: RunnerStatus, runningFor?: number) => ({
  id: "a",
  directory: "/a",
  name: "a",
  agentId: 1,
  gitHubUrl: "https://github.com/o/r",
  version: null,
  status,
  currentJob:
    runningFor === undefined
      ? null
      : {
          name: "test",
          repository: "o/r",
          workflow: "CI",
          runId: 1,
          jobId: 1,
          startedAt: at(runningFor),
          currentStep: null,
          stepCount: 0,
          steps: [],
          caches: null,
        },
});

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

test("puts critical problems first", () => {
  const alerts = findAlerts(
    [runner(RunnerStatus.STOPPED)],
    [record(JobResult.FAILED, 1)],
    disk(95),
    now,
  );

  expect(alerts.map((alert) => alert.severity)).toEqual(["CRITICAL", "CRITICAL", "WARNING"]);
});
