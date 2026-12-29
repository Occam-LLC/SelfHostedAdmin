import { z } from "@hono/zod-openapi";
import { OperationKind, OperationSchema } from "./operation";

/** Accepts `owner/repository`, `organization` or their address on GitHub. */
export const GitHubUrlSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^(https:\/\/)?(github\.com\/)?/, "").replace(/\/$/, ""))
  .pipe(z.string().regex(/^[\w.-]+(\/[\w.-]+)?$/))
  .transform((path) => `https://github.com/${path}`);

export const UnmanagedRunnerSchema = z
  .object({ directory: z.string(), name: z.string(), gitHubUrl: z.url() })
  .openapi("UnmanagedRunner");

export const RunnerManagementSchema = z
  .object({
    isConnected: z.boolean(),
    /** Changes that are going on or have failed. */
    operations: z.array(OperationSchema),
    /** Runners that were set up by hand and have to be taken over. */
    unmanaged: z.array(UnmanagedRunnerSchema),
  })
  .openapi("RunnerManagement");

export const AddRunnerRequestSchema = z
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
  })
  .openapi("AddRunnerRequest");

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
