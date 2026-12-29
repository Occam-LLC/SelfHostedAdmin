import { ApiError } from "@configs/apiFetch";
import { Operation, OperationError, OperationErrorCode, Runner } from "@generated/api";

/** Whether an operation that has not failed keeps a runner from being changed. */
export const isOccupied = (operations: Operation[], runner: Runner) =>
  operations.some((operation) => !operation.error && operation.runnerId === runner.id);

/** What the API accepts. */
export const MAX_PARALLELISM = 20;

/** Reads why a request failed. */
export function readProblem(error: unknown): NonNullable<OperationError> {
  if (error instanceof ApiError) {
    try {
      const body = JSON.parse(String(error.body)) as { error?: Partial<OperationError> };
      const code = Object.values(OperationErrorCode).find((value) => value === body.error?.code);
      if (code) return { code, detail: body.error?.detail ?? "" };
    } catch {
      // not from the API itself, so there is nothing to read
    }
  }
  return { code: OperationErrorCode.FAILED, detail: String(error) };
}
