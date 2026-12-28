import { describe, expect, it } from "vitest";
import { parseSteps } from "../../../src/services/runners/parseSteps";

const line = (second: number, text: string) =>
  `[2026-01-02 03:04:0${second}Z INFO StepsRunner] ${text}`;

describe("parseSteps", () => {
  it("lists each step with its result and times, leaving the last one running", () => {
    const text = [
      line(0, "Processing step: DisplayName='Checkout'"),
      line(0, "Starting the step."),
      line(2, "No need for updating job result with current step result 'Succeeded'."),
      line(2, "Processing step: DisplayName='Only on main'"),
      line(2, "No need for updating job result with current step result 'Skipped'."),
      line(2, "Processing step: DisplayName='Run 'test''"),
      line(5, "Update job result with current step result 'Failed'."),
      line(5, "Processing step: DisplayName='Post Checkout'"),
    ].join("\n");

    expect(parseSteps(text)).toEqual([
      {
        name: "Checkout",
        result: "SUCCEEDED",
        startedAt: "2026-01-02T03:04:00Z",
        completedAt: "2026-01-02T03:04:02Z",
      },
      {
        name: "Only on main",
        result: "SKIPPED",
        startedAt: "2026-01-02T03:04:02Z",
        completedAt: "2026-01-02T03:04:02Z",
      },
      {
        name: "Run 'test'",
        result: "FAILED",
        startedAt: "2026-01-02T03:04:02Z",
        completedAt: "2026-01-02T03:04:05Z",
      },
      {
        name: "Post Checkout",
        result: "RUNNING",
        startedAt: "2026-01-02T03:04:05Z",
        completedAt: null,
      },
    ]);
  });

  it("does not guess a result it does not know", () => {
    const text = [
      line(0, "Processing step: DisplayName='Background'"),
      line(0, "No need for updating job result with current step result ''."),
    ].join("\n");

    expect(parseSteps(text)).toMatchObject([{ result: "UNKNOWN" }]);
  });
});
