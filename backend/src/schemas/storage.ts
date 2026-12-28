import { z } from "@hono/zod-openapi";

export const StorageKind = {
  Tools: "TOOLS",
  Actions: "ACTIONS",
  Workspace: "WORKSPACE",
  Other: "OTHER",
} as const;
export type StorageKind = (typeof StorageKind)[keyof typeof StorageKind];

export const StorageItemSchema = z
  .object({
    runnerId: z.string(),
    kind: z.enum(StorageKind).openapi("StorageKind"),
    /** The repository a workspace belongs to. */
    name: z.string().nullable(),
    sizeBytes: z.number().int(),
  })
  .openapi("StorageItem");
export type StorageItem = z.infer<typeof StorageItemSchema>;

export const StorageSchema = z
  .object({
    measuredAt: z.iso.datetime(),
    /** The runners that were measured. One without items has an empty work folder. */
    runnerIds: z.array(z.string()),
    items: z.array(StorageItemSchema),
  })
  .openapi("Storage");
