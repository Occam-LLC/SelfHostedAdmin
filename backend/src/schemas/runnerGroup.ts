import { z } from "@hono/zod-openapi";
import { OperationErrorSchema, OperationKind, OperationSchema } from "./operation";

/** Accepts `owner/repository`, `organization` or their address on GitHub. */
export const GitHubUrlSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^(https:\/\/)?(github\.com\/)?/, "").replace(/\/$/, ""))
  .pipe(z.string().regex(/^[\w.-]+(\/[\w.-]+)?$/))
  .transform((path) => `https://github.com/${path}`);

export const RunnerGroupSchema = z
  .object({
    gitHubUrl: z.url(),
    /** Every label of the runners. Null when GitHub does not know them or could not be asked. */
    labels: z.array(z.string()).nullable(),
    customLabels: z.array(z.string()),
    runnerGroupId: z.number().int().nullable(),
    runnerIds: z.array(z.string()),
    error: OperationErrorSchema.nullable(),
  })
  .openapi("RunnerGroup");

export const UnmanagedRunnerSchema = z
  .object({ directory: z.string(), name: z.string(), gitHubUrl: z.url() })
  .openapi("UnmanagedRunner");

export const RunnerManagementSchema = z
  .object({
    isConnected: z.boolean(),
    maxParallelism: z.number().int(),
    groups: z.array(RunnerGroupSchema),
    /** Changes that are going on or have failed. */
    operations: z.array(OperationSchema),
    /** Runners that were set up by hand and have to be taken over. */
    unmanaged: z.array(UnmanagedRunnerSchema),
  })
  .openapi("RunnerManagement");

export const ScaleRequestSchema = z
  .object({
    gitHubUrl: GitHubUrlSchema.openapi({ type: "string" }),
    customLabels: z
      .array(
        z
          .string()
          .trim()
          .regex(/^[^,\s]{1,256}$/),
      )
      .max(50),
    runnerGroupId: z.number().int().nullable(),
    parallelism: z.number().int().min(1),
  })
  .openapi("ScaleRequest");

export const RunnerActionRequestSchema = z
  .object({
    kind: z
      .enum([
        OperationKind.Delete,
        OperationKind.Forget,
        OperationKind.Start,
        OperationKind.Stop,
        OperationKind.Restart,
      ])
      .openapi("RunnerAction"),
  })
  .openapi("RunnerActionRequest");
