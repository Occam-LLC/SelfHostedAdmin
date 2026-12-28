import { z } from "@hono/zod-openapi";

export const OperationKind = {
  Scale: "SCALE",
  Delete: "DELETE",
  /** Deletes a runner GitHub no longer lets us remove, from this machine only. */
  Forget: "FORGET",
  Start: "START",
  Stop: "STOP",
  Restart: "RESTART",
  Import: "IMPORT",
} as const;
export type OperationKind = (typeof OperationKind)[keyof typeof OperationKind];

export const OperationPhase = {
  Checking: "CHECKING",
  Downloading: "DOWNLOADING",
  Registering: "REGISTERING",
  Starting: "STARTING",
  Connecting: "CONNECTING",
  WaitingForJob: "WAITING_FOR_JOB",
  Stopping: "STOPPING",
  Removing: "REMOVING",
  Moving: "MOVING",
} as const;
export type OperationPhase = (typeof OperationPhase)[keyof typeof OperationPhase];

export const OperationErrorCode = {
  NotConnected: "NOT_CONNECTED",
  Forbidden: "FORBIDDEN",
  NotFound: "NOT_FOUND",
  Unreachable: "UNREACHABLE",
  DiskFull: "DISK_FULL",
  Timeout: "TIMEOUT",
  Failed: "FAILED",
} as const;
export type OperationErrorCode = (typeof OperationErrorCode)[keyof typeof OperationErrorCode];

export const OperationErrorSchema = z
  .object({
    code: z.enum(OperationErrorCode).openapi("OperationErrorCode"),
    /** What the failing program or GitHub said. */
    detail: z.string(),
  })
  .openapi("OperationError");
export type OperationError = z.infer<typeof OperationErrorSchema>;

export const OperationSchema = z
  .object({
    id: z.string(),
    kind: z.enum(OperationKind).openapi("OperationKind"),
    gitHubUrl: z.url(),
    /** The runner acted on, or null when a group is resized. */
    runnerId: z.string().nullable(),
    /** The labels jobs ask for, without the ones GitHub adds by itself. Null unless a group is resized. */
    customLabels: z.array(z.string()).nullable(),
    runnerGroupId: z.number().int().nullable(),
    /** The number of runners a group ends up with. */
    target: z.number().int().nullable(),
    /** The runner being worked on. */
    runnerName: z.string().nullable(),
    phase: z.enum(OperationPhase).openapi("OperationPhase"),
    /** Set once the operation has stopped without finishing. */
    error: OperationErrorSchema.nullable(),
  })
  .openapi("Operation");
export type Operation = z.infer<typeof OperationSchema>;

export const OperationIdParamSchema = z.object({
  operationId: z.string().openapi({ param: { name: "operationId", in: "path" } }),
});

export const ProblemSchema = z.object({ error: OperationErrorSchema }).openapi("Problem");
