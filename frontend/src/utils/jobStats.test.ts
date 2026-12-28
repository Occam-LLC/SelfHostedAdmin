import { describe, expect, test } from "bun:test";
import { JobRecord, JobResult } from "@generated/api";
import { bucketJobs, groupByType, median, Period, summarize, utilization } from "./jobStats";

const now = Date.parse("2026-01-02T12:30:00Z");

const job = (minutesAgo: number, minutes: number, result: JobResult, name = "build") => ({
  runnerId: "r",
  name,
  result,
  startedAt: new Date(now - minutesAgo * 60_000).toISOString(),
  completedAt: new Date(now - (minutesAgo - minutes) * 60_000).toISOString(),
  workflow: "CI",
  repository: "o/r",
  runUrl: null,
  caches: null,
});

const jobs: JobRecord[] = [
  job(10, 2, JobResult.SUCCEEDED),
  job(20, 4, JobResult.FAILED),
  job(90, 6, JobResult.CANCELED, "deploy"),
];

describe("job statistics", () => {
  test("rates success against failures only", () => {
    expect(summarize(jobs, now)).toMatchObject({
      total: 3,
      successRate: 0.5,
      totalMs: 12 * 60_000,
      medianMs: 4 * 60_000,
    });
  });

  test("has no rate or median without finished jobs", () => {
    expect(summarize([], now)).toMatchObject({ successRate: null, medianMs: null, maxMs: null });
  });

  test("takes the mean of the two middle values", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  test("measures utilization from the first job when history is short", () => {
    expect(utilization(jobs, 2, 0, now)).toBeCloseTo(12 / 180);
  });

  test("puts each job in its hour", () => {
    const buckets = bucketJobs(jobs, Period.Day, now);

    expect(buckets).toHaveLength(24);
    expect(
      buckets.slice(-2).map(({ succeeded, failed, other }) => [succeeded, failed, other]),
    ).toEqual([
      [0, 0, 1],
      [1, 1, 0],
    ]);
  });

  test("lists the job kind that used the most time first", () => {
    expect(groupByType(jobs, now).map((group) => group.name)).toEqual(["build", "deploy"]);
  });
});
