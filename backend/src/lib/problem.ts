import { ProblemSchema } from "../schemas/operation";

/** The response of a request that could not be carried out. */
export const problem = (description: string) => ({
  description,
  content: { "application/json": { schema: ProblemSchema } },
});
export const jsonBody = <T>(schema: T) => ({
  required: true,
  content: { "application/json": { schema } },
});
export const jsonResponse = <T>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
