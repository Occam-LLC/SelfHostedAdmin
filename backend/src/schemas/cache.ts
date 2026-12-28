import { z } from "@hono/zod-openapi";

export const CacheOutcome = {
  Hit: "HIT",
  /** An older cache was restored through one of the restore keys. */
  Partial: "PARTIAL",
  Miss: "MISS",
} as const;
export type CacheOutcome = (typeof CacheOutcome)[keyof typeof CacheOutcome];

export const CacheLookupSchema = z
  .object({
    /** Null when the action does not log which key it looked for. */
    key: z.string().nullable(),
    outcome: z.enum(CacheOutcome).openapi("CacheOutcome"),
  })
  .openapi("CacheLookup");
export type CacheLookup = z.infer<typeof CacheLookupSchema>;
