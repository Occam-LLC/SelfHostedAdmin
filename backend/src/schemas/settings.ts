import { z } from "@hono/zod-openapi";
import { OperationErrorSchema } from "./operation";

export const GitHubAppSchema = z
  .object({
    id: z.number().int(),
    /** The account that owns the app. It works for the repositories of this account only. */
    owner: z.string(),
    /** Where the user chooses the repositories. */
    repositoriesUrl: z.url(),
    /** Where the app itself is changed or deleted. */
    settingsUrl: z.url(),
    /** Whether any repository has been chosen. */
    isInstalled: z.boolean(),
    /** Why the app cannot be used. */
    error: OperationErrorSchema.nullable(),
  })
  .openapi("GitHubApp");

export const GitHubStatusSchema = z
  .object({
    apps: z.array(GitHubAppSchema),
    /** The account the token belongs to, or null when no token is saved. */
    login: z.string().nullable(),
    /** Where the installed runners are registered, and why they cannot be changed there. */
    targets: z.array(z.object({ gitHubUrl: z.url(), error: OperationErrorSchema.nullable() })),
  })
  .openapi("GitHubStatus");

export const GitHubConnectRequestSchema = z
  .object({ token: z.string().trim().min(1).max(500) })
  .openapi("GitHubConnectRequest");

export const CreateGitHubAppRequestSchema = z
  .object({
    /** The account or organization that the repositories belong to. */
    owner: z
      .string()
      .trim()
      .regex(/^[\w-]{1,100}$/),
    /** Where the browser has this dashboard open, so that GitHub can send it back. */
    origin: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  })
  .openapi("CreateGitHubAppRequest");

export const GitHubAppFormSchema = z
  .object({
    /** The page on GitHub that the browser sends the manifest to. */
    action: z.url(),
    manifest: z.string(),
  })
  .openapi("GitHubAppForm");

export const GitHubAppCreatedQuerySchema = z.object({
  code: z.string().max(200).optional(),
  state: z.string().max(200).optional(),
});

export const GitHubAppIdParamSchema = z.object({
  appId: z
    .string()
    .regex(/^\d+$/)
    .openapi({ param: { name: "appId", in: "path" } }),
});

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
