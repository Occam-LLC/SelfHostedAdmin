import { describe, expect, it } from "vitest";
import { parseWorkerLog } from "../../../src/services/runners/parseWorkerLog";
import { workerLog, workerLogName } from "./workerLog";

describe("parseWorkerLog", () => {
  it("returns the job with numeric ids and the start time taken from the file name", () => {
    expect(parseWorkerLog(workerLogName, workerLog)).toEqual({
      name: 'build "web"',
      repository: "owner/repo",
      workflow: "CI",
      runId: 100,
      jobId: 200,
      startedAt: "2026-01-02T03:04:05Z",
      currentStep: null,
      stepCount: 0,
      steps: [],
      recordId: "33333333-3333-3333-3333-333333333333",
    });
  });

  it("reports the step that started last", () => {
    const steps = ["Checkout", "Run 'test'"]
      .map(
        (step) => `[2026-01-02 03:04:06Z INFO StepsRunner] Processing step: DisplayName='${step}'`,
      )
      .join("\n");

    expect(parseWorkerLog(workerLogName, `${workerLog}\n${steps}`)).toMatchObject({
      currentStep: "Run 'test'",
      stepCount: 2,
    });
  });

  it.each([
    ["the job message is not written yet", workerLogName, "[INFO Worker] starting"],
    ["the file name has no timestamp", "Worker.log", workerLog],
  ])("returns undefined when %s", (_, name, text) => {
    expect(parseWorkerLog(name, text)).toBeUndefined();
  });
});
