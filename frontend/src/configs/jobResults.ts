import { JobResult } from "@generated/api";

/** How each job result is colored. */
export const jobResults = {
  RUNNING: { color: "active" },
  SUCCEEDED: { color: "ok" },
  FAILED: { color: "bad" },
  CANCELED: { color: "muted" },
  UNKNOWN: { color: "muted" },
} as const satisfies Record<JobResult, object>;
