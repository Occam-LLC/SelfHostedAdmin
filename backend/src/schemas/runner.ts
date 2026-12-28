import { z } from "@hono/zod-openapi";

export const RunnerStatus = { Stopped: "STOPPED", Idle: "IDLE", Busy: "BUSY" } as const;
export type RunnerStatus = (typeof RunnerStatus)[keyof typeof RunnerStatus];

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
