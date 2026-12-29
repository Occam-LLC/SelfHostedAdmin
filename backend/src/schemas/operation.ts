import { z } from "@hono/zod-openapi";

export const OperationKind = {
  /** Installs a new runner with its parallelism. */
  Add: "ADD",
  /** Changes the parallelism of a runner. */
  Resize: "RESIZE",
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

/** An operation as it is stored. The runner is known by what decides which jobs it takes. */
export const StoredOperationSchema = z.object({
  id: z.string(),
  kind: z.enum(OperationKind).openapi("OperationKind"),
  gitHubUrl: z.url(),
  /** Without the labels every runner gets. Null when they are not known. */
  customLabels: z.array(z.string()).nullable(),
  /** The runner group of an organization. Null for its default one. */
  runnerGroupId: z.number().int().nullable(),
  /** The parallelism to reach. Null for the kinds that do not change it. */
  parallelism: z.number().int().nullable(),
  /** What is acted on, for the kinds that do not change the parallelism. Labels can change meanwhile. */
  directories: z.array(z.string()).nullable(),
  /** Where a runner that is taken over was set up. Null for the other kinds. */
  origin: z.string().nullable(),
  phase: z.enum(OperationPhase).openapi("OperationPhase"),
  /** Set once the operation has stopped without finishing. */
  error: OperationErrorSchema.nullable(),
});
export type Operation = z.infer<typeof StoredOperationSchema>;

export const OperationSchema = StoredOperationSchema.pick({
  id: true,
  kind: true,
  gitHubUrl: true,
  parallelism: true,
  phase: true,
  error: true,
})
  .extend({
    /** Null until a new runner is there, and for one that is taken over. */
    runnerId: z.string().nullable(),
    runnerName: z.string(),
  })
  .openapi("Operation");
export type OperationResponse = z.infer<typeof OperationSchema>;

export const OperationIdParamSchema = z.object({
  operationId: z.string().openapi({ param: { name: "operationId", in: "path" } }),
});

export const ProblemSchema = z.object({ error: OperationErrorSchema }).openapi("Problem");
