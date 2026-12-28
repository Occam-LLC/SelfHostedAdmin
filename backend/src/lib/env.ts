import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export const env = z
  .object({
    PORT: z.coerce.number().int().default(43110),
    RUNNERS_ROOT: z.string().min(1).default(homedir()),
    DATA_DIR: z.string().min(1).default(join(homedir(), ".selfhostedadmin")),
  })
  .parse(process.env);
