import { z } from "@hono/zod-openapi";
import { CacheLookupSchema } from "./cache";

export const RunnerStatus = { Stopped: "STOPPED", Idle: "IDLE", Busy: "BUSY" } as const;
export type RunnerStatus = (typeof RunnerStatus)[keyof typeof RunnerStatus];

export const StepResult = {
  Running: "RUNNING",
  Succeeded: "SUCCEEDED",
  Failed: "FAILED",
  Canceled: "CANCELED",
  Skipped: "SKIPPED",
  Unknown: "UNKNOWN",
} as const;
export type StepResult = (typeof StepResult)[keyof typeof StepResult];

export const StepSchema = z
  .object({
    name: z.string(),
    result: z.enum(StepResult).openapi("StepResult"),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().nullable(),
  })
  .openapi("Step");
export type Step = z.infer<typeof StepSchema>;

export const JobSchema = z
  .object({
    name: z.string(),
    repository: z.string(),
    workflow: z.string(),
    runId: z.coerce.number().int(),
    jobId: z.coerce.number().int(),
    startedAt: z.iso.datetime(),
    currentStep: z.string().nullable(),
    stepCount: z.number().int(),
    /** The steps reached so far. */
    steps: z.array(StepSchema),
    /** Null until the job's log has been read. */
    caches: z.array(CacheLookupSchema).nullable(),
  })
  .openapi("Job");
export type Job = z.infer<typeof JobSchema>;

export const RunnerSchema = z
  .object({
    id: z.string(),
    directory: z.string(),
    name: z.string(),
    agentId: z.number().int(),
    gitHubUrl: z.url(),
    status: z.enum(RunnerStatus).openapi("RunnerStatus"),
    currentJob: JobSchema.nullable(),
    version: z.string().nullable(),
  })
  .openapi("Runner");
export type RunnerResponse = z.infer<typeof RunnerSchema>;

export const RunnerListSchema = z.object({ runners: z.array(RunnerSchema) }).openapi("RunnerList");

export const RunnerIdParamSchema = z
  .object({ runnerId: z.string().openapi({ param: { name: "runnerId", in: "path" } }) })
  .openapi("RunnerIdParam");
