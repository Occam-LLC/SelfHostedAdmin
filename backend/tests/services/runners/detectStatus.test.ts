import { describe, expect, it } from "vitest";
import { RunnerStatus } from "../../../src/schemas/runner";
import { detectStatus } from "../../../src/services/runners/detectStatus";

const listener = "/r/a/bin/Runner.Listener run --startuptype service";
const worker = "/r/a/bin/Runner.Worker spawnclient 1 2";

describe("detectStatus", () => {
  it.each([
    ["no process is stopped", [], RunnerStatus.Stopped],
    ["a listener alone is idle", [listener], RunnerStatus.Idle],
    ["a worker means busy", [listener, worker], RunnerStatus.Busy],
    [
      "a worker of a runner that updated itself means busy",
      [listener, "/r/a/bin.2.339.0/Runner.Worker spawnclient 1 2"],
      RunnerStatus.Busy,
    ],
    [
      "another runner's processes are ignored",
      ["/r/a-2/bin/Runner.Worker x"],
      RunnerStatus.Stopped,
    ],
  ])("%s", (_, commandLines, expected) => {
    expect(detectStatus("/r/a", commandLines)).toBe(expected);
  });
});
