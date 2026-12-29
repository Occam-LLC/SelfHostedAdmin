import { expect, test } from "bun:test";
import { Runner, RunnerStatus } from "@generated/api";
import { pickRemoval } from "./operations";

const runner = (id: string, status: RunnerStatus) => ({ id, status }) as Runner;

test("removes a stopped runner first, then an idle one, and the newest of them", () => {
  const busy = runner("repo-11", RunnerStatus.BUSY);
  const idle = [runner("repo-9", RunnerStatus.IDLE), runner("repo-10", RunnerStatus.IDLE)];
  const stopped = runner("repo-1", RunnerStatus.STOPPED);
  expect(pickRemoval([busy, ...idle, stopped])).toBe(stopped);
  expect(pickRemoval([busy, ...idle])?.id).toBe("repo-10");
  expect(pickRemoval([busy])).toBe(busy);
  expect(pickRemoval([])).toBeUndefined();
});
