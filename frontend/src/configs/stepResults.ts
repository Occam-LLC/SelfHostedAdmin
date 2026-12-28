import { StepResult } from "@generated/api";

/** How each step result is colored. */
export const stepResults = {
  RUNNING: { color: "active" },
  SUCCEEDED: { color: "ok" },
  FAILED: { color: "bad" },
  CANCELED: { color: "muted" },
  SKIPPED: { color: "muted" },
  UNKNOWN: { color: "muted" },
} as const satisfies Record<StepResult, object>;
