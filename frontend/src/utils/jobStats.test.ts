import { describe, expect, test } from "bun:test";
import { JobRecord, JobResult } from "@generated/api";
import {
  bucketJobs,
  groupByType,
  median,
  Period,
  periodStart,
  summarize,
  utilization,
} from "./jobStats";

const now = Date.parse("2026-01-02T12:30:00Z");

const job = (minutesAgo: number, minutes: number, result: JobResult, name = "build") => ({
  id: null,
  runnerId: "r",
  instance: { name: "r-1", number: 1 },
  name,
  result,
  startedAt: new Date(now - minutesAgo * 60_000).toISOString(),
  completedAt: new Date(now - (minutesAgo - minutes) * 60_000).toISOString(),
  workflow: "CI",
  repository: "o/r",
  jobUrl: null,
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
    const since = (minutesAgo: number) => ({
      firstJobAt: new Date(now - minutesAgo * 60_000).toISOString(),
      addedAt: new Date(now - 9999 * 60_000).toISOString(),
    });

    expect(utilization(jobs, [since(90), since(30)], 0, now)).toBeCloseTo(12 / 180);
    // the runners were idle before the first job of the period
    expect(utilization(jobs, [since(9000)], now - 600 * 60_000, now)).toBeCloseTo(12 / 600);
    expect(
      utilization([], [{ firstJobAt: null, addedAt: new Date(now).toISOString() }], 0, now),
    ).toBeNull();
  });

  test("counts a runner only while it was there", () => {
    const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
    const runners = [
      { firstJobAt: at(90), addedAt: at(90) },
      { firstJobAt: null, addedAt: at(30) },
      { firstJobAt: null, addedAt: at(80), removedAt: at(60) },
    ];

    expect(utilization(jobs, runners, 0, now)).toBeCloseTo(12 / (90 + 30 + 20));
  });

  test("puts each job in its hour", () => {
    const buckets = bucketJobs(jobs, Period.Day, now);

    expect(buckets).toHaveLength(25);
    expect(
      buckets.slice(-2).map(({ succeeded, failed, other }) => [succeeded, failed, other]),
    ).toEqual([
      [0, 0, 1],
      [1, 1, 0],
    ]);
  });

  test.each(Object.values(Period))("charts every job of the period: %s", (period) => {
    const hourly = Array.from({ length: 24 * 31 }, (_, hours) =>
      job(hours * 60 + 1, 1, JobResult.SUCCEEDED),
    ).filter((item) => Date.parse(item.startedAt) >= periodStart(period, now));
    const charted = bucketJobs(hourly, period, now).reduce(
      (sum, { succeeded }) => sum + succeeded,
      0,
    );

    expect(charted).toBe(hourly.length);
  });

  test("lists the job kind that used the most time first", () => {
    expect(groupByType(jobs, now).map((group) => group.name)).toEqual(["build", "deploy"]);
  });
});
