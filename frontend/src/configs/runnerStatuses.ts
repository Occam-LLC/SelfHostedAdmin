import { RunnerStatus } from "@generated/api";

/** How each runner status is colored. */
export const runnerStatuses = {
  STOPPED: { color: "muted" },
  IDLE: { color: "ok" },
  BUSY: { color: "active" },
} as const satisfies Record<RunnerStatus, object>;
