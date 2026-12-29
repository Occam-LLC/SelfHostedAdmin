import { z } from "@hono/zod-openapi";
import { OperationKind, OperationSchema } from "./operation";

export const MAX_PARALLELISM = 20;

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

const ParallelismSchema = z.number().int().min(1).max(MAX_PARALLELISM);

// GitHub adds the ones that fit by itself
const COMMON_LABELS = ["self-hosted", "macos", "linux", "windows", "x64", "arm64", "arm"];

/** GitHub does not tell `iOS` from `ios`. */
const cleanLabels = (labels: string[]) => {
  const byName = new Map(labels.map((label) => [label.toLowerCase(), label]));
  return [...byName.entries()].flatMap(([key, label]) =>
    COMMON_LABELS.includes(key) ? [] : [label],
  );
};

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
      .max(50)
      .transform(cleanLabels),
    parallelism: ParallelismSchema,
  })
  .openapi("AddRunnerRequest");

export const ParallelismRequestSchema = z
  .object({ parallelism: ParallelismSchema })
  .openapi("ParallelismRequest");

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
