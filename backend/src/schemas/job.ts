import { z } from "@hono/zod-openapi";
import { CacheLookupSchema } from "./cache";
import { InstanceNameSchema, StepSchema } from "./runner";

export const JobResult = {
  Running: "RUNNING",
  Succeeded: "SUCCEEDED",
  Failed: "FAILED",
  Canceled: "CANCELED",
  Unknown: "UNKNOWN",
} as const;
export type JobResult = (typeof JobResult)[keyof typeof JobResult];

export const JobRecordSchema = z
  .object({
    /** Null when the runner has deleted the worker log. */
    id: z.string().nullable(),
    runnerId: z.string(),
    /** The one of the runner that ran the job. */
    instance: InstanceNameSchema,
    name: z.string(),
    result: z.enum(JobResult).openapi("JobResult"),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().nullable(),
    workflow: z.string().nullable(),
    repository: z.string().nullable(),
    jobUrl: z.url().nullable(),
    /** Null when the job ran while SelfHostedAdmin was not running. */
    caches: z.array(CacheLookupSchema).nullable(),
  })
  .openapi("JobRecord");
export type JobRecordResponse = z.infer<typeof JobRecordSchema>;

export const JobListSchema = z.object({ jobs: z.array(JobRecordSchema) }).openapi("JobList");

export const JobDetailSchema = JobRecordSchema.extend({
  id: z.string(),
  /** The steps the job reached, in order. */
  steps: z.array(StepSchema),
  hasLog: z.boolean(),
  /** Part of the log was written while SelfHostedAdmin was not running, and is lost. */
  logIncomplete: z.boolean(),
}).openapi("JobDetail");
export type JobDetailResponse = z.infer<typeof JobDetailSchema>;

// the id names a directory, so nothing but a GUID may pass
export const JobIdParamSchema = z
  .object({
    jobId: z
      .string()
      .regex(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
      .openapi({ param: { name: "jobId", in: "path" } }),
  })
  .openapi("JobIdParam");
