import { rm } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { env } from "../lib/env";
import { readJson, writeJson } from "../lib/jsonFile";

const file = () => join(env.DATA_DIR, "github.json");
const GitHubConnectionSchema = z.object({ token: z.string(), login: z.string() });

/** Returns the saved GitHub token and whose it is, or undefined before the first connection. */
export const readGitHubConnection = () => readJson(file(), GitHubConnectionSchema);
export const saveGitHubConnection = (value: z.infer<typeof GitHubConnectionSchema>) =>
  writeJson(file(), value);
export const removeGitHubConnection = () => rm(file(), { force: true });
