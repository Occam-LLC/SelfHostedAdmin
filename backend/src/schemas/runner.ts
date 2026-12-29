import { z } from "@hono/zod-openapi";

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
    /** Null until the worker has logged it. */
    id: z.string().nullable(),
    name: z.string(),
    repository: z.string(),
    workflow: z.string(),
    runId: z.coerce.number().int(),
    jobId: z.coerce.number().int(),
    startedAt: z.iso.datetime(),
    currentStep: z.string().nullable(),
    stepCount: z.number().int(),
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
    /** False when the runner's service keeps no log, so its finished jobs are not known. */
    hasHistory: z.boolean(),
    /** When the oldest job in the runner's service log started. */
    firstJobAt: z.iso.datetime().nullable(),
    /** When the runner was registered. */
    addedAt: z.iso.datetime(),
    /** The labels on GitHub without those every runner gets. Null while GitHub has not told them. */
    customLabels: z.array(z.string()).nullable(),
  })
  .openapi("Runner");
export type RunnerResponse = z.infer<typeof RunnerSchema>;

/** A runner that is gone, whose jobs stay in the history for 30 days. */
export const RemovedRunnerSchema = RunnerSchema.pick({
  id: true,
  name: true,
  firstJobAt: true,
  addedAt: true,
  customLabels: true,
})
  .extend({ removedAt: z.iso.datetime() })
  .openapi("RemovedRunner");
export type RemovedRunnerResponse = z.infer<typeof RemovedRunnerSchema>;

export const RunnerListSchema = z
  .object({ runners: z.array(RunnerSchema), removed: z.array(RemovedRunnerSchema) })
  .openapi("RunnerList");

export const RunnerIdParamSchema = z.object({
  runnerId: z.string().openapi({ param: { name: "runnerId", in: "path" } }),
});
