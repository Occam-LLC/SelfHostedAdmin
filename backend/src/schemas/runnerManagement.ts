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

export const AddRunnersRequestSchema = z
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
    count: z.number().int().min(1).max(10),
  })
  .openapi("AddRunnersRequest");

/** The runners that take the same jobs: same address, labels and runner group. */
export const RunnerGroupSchema = z
  .object({
    labels: z.array(z.string()),
    /** The number of runners once the changes that are going on have finished. */
    parallelism: z.number().int(),
    /** The runners on this machine, the one asked about among them. */
    runnerIds: z.array(z.string()),
    /** The additions to the group that are going on or have failed. */
    additionIds: z.array(z.string()),
  })
  .openapi("RunnerGroup");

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
