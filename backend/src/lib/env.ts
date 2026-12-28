import { homedir } from "node:os";
import { z } from "zod";

export const env = z
  .object({
    PORT: z.coerce.number().int().default(43110),
    RUNNERS_ROOT: z.string().min(1).default(homedir()),
  })
  .parse(process.env);
