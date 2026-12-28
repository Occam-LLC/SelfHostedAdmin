import { z } from "@hono/zod-openapi";
import { OperationErrorSchema } from "./operation";

export const GitHubStatusSchema = z
  .object({
    /** The account the token belongs to, or null before the first connection. */
    login: z.string().nullable(),
    /** Where the installed runners are registered, and why they cannot be changed there. */
    targets: z.array(z.object({ gitHubUrl: z.url(), error: OperationErrorSchema.nullable() })),
  })
  .openapi("GitHubStatus");

export const GitHubConnectRequestSchema = z
  .object({ token: z.string().trim().min(1).max(500) })
  .openapi("GitHubConnectRequest");

export const RepositoryListSchema = z
  .object({ repositories: z.array(z.url()) })
  .openapi("RepositoryList");

export const CommitSchema = z
  .object({ id: z.string(), committedAt: z.string(), title: z.string() })
  .openapi("Commit");

export const AppStatusSchema = z
  .object({
    current: CommitSchema,
    /** Tells one run of the service from the next. */
    startedAt: z.iso.datetime(),
    /** Whether the service comes back by itself after a restart. */
    isRestartable: z.boolean(),
    isUpdating: z.boolean(),
    /** Why the last update was not installed. */
    updateError: z.string().nullable(),
  })
  .openapi("AppStatus");

export const NewCommitsSchema = z.object({ commits: z.array(CommitSchema) }).openapi("NewCommits");
