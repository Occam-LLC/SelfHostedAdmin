import { z } from "@hono/zod-openapi";
import { CacheLookupSchema } from "./cache";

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
    runnerId: z.string(),
    name: z.string(),
    result: z.enum(JobResult).openapi("JobResult"),
    startedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().nullable(),
    workflow: z.string().nullable(),
    repository: z.string().nullable(),
    runUrl: z.url().nullable(),
    /** Null when the job ran while SelfHostedAdmin was not running. */
    caches: z.array(CacheLookupSchema).nullable(),
  })
  .openapi("JobRecord");
export type JobRecordResponse = z.infer<typeof JobRecordSchema>;

export const JobListSchema = z.object({ jobs: z.array(JobRecordSchema) }).openapi("JobList");
