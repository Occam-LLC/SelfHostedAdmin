import { z } from "@hono/zod-openapi";

export const SystemSchema = z
  .object({
    hostname: z.string(),
    cpuCount: z.number().int(),
    loadAverage: z.number(),
    memoryUsedBytes: z.number().int(),
    memoryTotalBytes: z.number().int(),
    diskUsedBytes: z.number().int(),
    diskTotalBytes: z.number().int(),
    uptimeSeconds: z.number(),
  })
  .openapi("System");
export type SystemResponse = z.infer<typeof SystemSchema>;
