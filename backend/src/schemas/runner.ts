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

/** Names one of the runners registered on GitHub that make up a runner of the screens. */
export const InstanceNameSchema = z
  .object({
    /** The name GitHub has for it. */
    name: z.string(),
    /** What the screens show instead of the name, if it has one. Never that of another instance. */
    number: z.number().int().nullable(),
  })
  .openapi("InstanceName");

export const InstanceSchema = InstanceNameSchema.extend({
  directory: z.string(),
  status: z.enum(RunnerStatus).openapi("RunnerStatus"),
  currentJob: JobSchema.nullable(),
  version: z.string().nullable(),
  /** False when its service keeps no log, so its finished jobs are not known. */
  hasHistory: z.boolean(),
  /** When the oldest job in its service log started. */
  firstJobAt: z.iso.datetime().nullable(),
  /** When it was registered. */
  addedAt: z.iso.datetime(),
}).openapi("Instance");
export type InstanceResponse = z.infer<typeof InstanceSchema>;

/** One that is gone, whose jobs stay in the history for 30 days. */
export const RemovedInstanceSchema = InstanceSchema.pick({
  name: true,
  number: true,
  firstJobAt: true,
  addedAt: true,
})
  .extend({ removedAt: z.iso.datetime() })
  .openapi("RemovedInstance");

/** What takes the jobs for the same labels, address and runner group, as many at a time as it has instances. */
export const RunnerSchema = z
  .object({
    /** Its labels, as they stand in addresses. */
    id: z.string(),
    /** What the id is while other runners have the same labels, or have not. */
    otherIds: z.array(z.string()),
    name: z.string(),
    gitHubUrl: z.url(),
    /** Without the labels every runner gets. Null while GitHub has not told them. */
    customLabels: z.array(z.string()).nullable(),
    /** The number of instances once the change that is going on has finished. */
    parallelism: z.number().int(),
    instances: z.array(InstanceSchema),
    removedInstances: z.array(RemovedInstanceSchema),
  })
  .openapi("Runner");

/** A runner without instances, whose jobs stay in the history for 30 days. */
export const RemovedRunnerSchema = RunnerSchema.pick({
  id: true,
  otherIds: true,
  name: true,
  removedInstances: true,
}).openapi("RemovedRunner");

/** A runner that is being added, none of whose instances is there yet. */
export const CreatingRunnerSchema = RunnerSchema.pick({
  name: true,
  gitHubUrl: true,
  parallelism: true,
})
  .extend({
    operationId: z.string(),
    /** True when the installation has stopped without finishing. */
    hasFailed: z.boolean(),
  })
  .openapi("CreatingRunner");

export const RunnerListSchema = z
  .object({
    runners: z.array(RunnerSchema),
    creating: z.array(CreatingRunnerSchema),
    removed: z.array(RemovedRunnerSchema),
  })
  .openapi("RunnerList");

export const RunnerIdParamSchema = z.object({
  runnerId: z.string().openapi({ param: { name: "runnerId", in: "path" } }),
});
