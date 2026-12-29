import { expect, test } from "bun:test";
import { JobRecord, JobResult } from "@generated/api";
import {
  filterJobs,
  filterJobsAsOf,
  JobFilter,
  jobKey,
  lastChange,
  pickJobs,
  readFilter,
  runnerHref,
  writeFilter,
} from "./jobFilter";
import { Period } from "./jobStats";

const now = Date.parse("2026-01-10T12:00:00Z");

const job = (hoursAgo: number, changes: Partial<JobRecord> = {}): JobRecord => ({
  id: null,
  runnerId: "a",
  instance: { name: "a-1", number: 1 },
  name: "test",
  result: JobResult.SUCCEEDED,
  startedAt: new Date(now - hoursAgo * 3_600_000).toISOString(),
  completedAt: null,
  workflow: "CI",
  repository: "o/r",
  jobUrl: null,
  caches: null,
  ...changes,
});

const filters: Partial<JobFilter>[] = [
  {},
  { period: Period.Day, result: JobResult.FAILED },
  { runnerId: "my runner & co" },
  { type: { repository: "o/r", workflow: "CI", name: "build (a, b)" } },
  { type: { repository: null, workflow: null, name: "test" } },
];

test.each(filters)("survives the URL: %p", (filter) => {
  expect(readFilter(new URLSearchParams(writeFilter(filter).toString()))).toEqual({
    period: Period.Week,
    result: null,
    runnerId: null,
    type: null,
    ...filter,
  });
});

test("ignores values it does not know", () => {
  expect(readFilter(new URLSearchParams("period=YEAR&result=NOPE"))).toMatchObject({
    period: Period.Week,
    result: null,
  });
});

test("combines every condition", () => {
  const jobs = [
    job(1),
    job(30),
    job(2, { result: JobResult.FAILED }),
    job(3, { runnerId: "b" }),
    job(4, { workflow: null, repository: null }),
  ];
  const count = (filter: Partial<JobFilter>) => filterJobs(jobs, filter, now).length;

  expect(count({})).toBe(5);
  expect(count({ period: Period.Day })).toBe(4);
  expect(count({ result: JobResult.FAILED })).toBe(1);
  expect(count({ runnerId: "b" })).toBe(1);
  expect(count({ type: { repository: null, workflow: null, name: "test" } })).toBe(1);
  expect(count({ period: Period.Day, runnerId: "a", type: jobs[0]! })).toBe(2);
});

test("keeps a later page as it was, whatever starts or ends meanwhile", () => {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const record = (startedAt: string, completedAt: string | null, result: JobResult) => ({
    id: null,
    runnerId: "r",
    instance: { name: "r-1", number: 1 },
    name: "build",
    result,
    startedAt,
    completedAt,
    workflow: "CI",
    repository: "owner/repo",
    jobUrl: null,
    caches: null,
  });
  const failed = record(at(30), at(20), JobResult.FAILED);
  const opened = lastChange([record(at(10), null, JobResult.RUNNING), failed]);
  const later = [
    record(at(1), null, JobResult.RUNNING),
    record(at(10), at(2), JobResult.FAILED),
    failed,
  ];

  expect(filterJobsAsOf(later, {}, opened)).toEqual(later.slice(1));
  expect(filterJobsAsOf(later, { result: JobResult.FAILED }, opened)).toEqual([failed]);
});

test("finds the jobs of an opened list again, whatever has become of them", () => {
  const starting = job(1, { result: JobResult.RUNNING, workflow: null, repository: null });
  const older = job(2);
  const keys = [starting, older].map(jobKey);
  const cutOff = job(1, { id: "1", result: JobResult.UNKNOWN });

  expect(pickJobs([job(0), cutOff, older], keys)).toEqual([cutOff, older]);
  // the oldest jobs leave the history
  expect(pickJobs([cutOff], keys)).toEqual([cutOff]);
});

test("tells apart the jobs a runner started at the same time", () => {
  const first = job(1);
  const second = job(1, { instance: { name: "a-2", number: 2 } });
  expect(pickJobs([first, second], [second, first].map(jobKey))).toEqual([second, first]);
});

test("keeps the address of a runner readable", () => {
  expect(runnerHref("docker,16gb@web")).toBe("/runners/docker,16gb@web");
});
