import { describe, expect, it } from "vitest";
import { parseServiceLog } from "../../../src/services/jobs/parseServiceLog";

const start = (time: string) => `2026-01-01 ${time}Z: Running job: build`;
const end = (time: string, result: string) =>
  `2026-01-01 ${time}Z: Job build completed with result: ${result}`;

describe("parseServiceLog", () => {
  it("pairs start and completion lines", () => {
    const log = ["Listening", start("00:00:00"), end("00:01:00", "Failed")].join("\n");

    expect(parseServiceLog(log)).toEqual([
      {
        name: "build",
        result: "FAILED",
        startedAt: "2026-01-01T00:00:00Z",
        completedAt: "2026-01-01T00:01:00Z",
      },
    ]);
  });

  it("marks a job that never completed as unknown once another starts", () => {
    const log = [start("00:00:00"), start("00:05:00")].join("\n");

    expect(parseServiceLog(log).map((job) => job.result)).toEqual(["UNKNOWN", "RUNNING"]);
  });

  it.each([
    ["a result this version does not know", [start("00:00:00"), end("00:01:00", "Skipped")], 1],
    ["a completion without a start", [end("00:01:00", "Succeeded")], 0],
  ])("tolerates %s", (_, lines, count) => {
    const jobs = parseServiceLog(lines.join("\n"));

    expect(jobs).toHaveLength(count);
    expect(jobs.every((job) => job.result === "UNKNOWN")).toBe(true);
  });
});
