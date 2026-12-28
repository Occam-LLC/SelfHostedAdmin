import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

export const env = z
  .object({
    PORT: z.coerce.number().int().default(43110),
    DATA_DIR: z.string().min(1).default(join(homedir(), ".selfhostedadmin")),
    // not inside DATA_DIR: some build tools skip files below a hidden directory
    RUNNERS_DIR: z.string().min(1).default(join(homedir(), "SelfHostedAdmin-runners")),
    GITHUB_API_URL: z.url().default("https://api.github.com"),
  })
  .parse(process.env);
