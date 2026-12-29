import { ApiError } from "@configs/apiFetch";
import {
  Operation,
  OperationError,
  OperationErrorCode,
  Runner,
  RunnerStatus,
} from "@generated/api";

/** Whether an operation that has not failed keeps a runner from being changed. */
export const isOccupied = (operations: Operation[], runner: Runner) =>
  operations.some((operation) => !operation.error && operation.runnerId === runner.id);

const REMOVAL_ORDER = [RunnerStatus.STOPPED, RunnerStatus.IDLE, RunnerStatus.BUSY];

/** The runner that is missed least: a stopped one, else an idle one, and the newest of those. */
export const pickRemoval = (runners: Runner[]): Runner | undefined =>
  [...runners].sort(
    (a, b) =>
      REMOVAL_ORDER.indexOf(a.status) - REMOVAL_ORDER.indexOf(b.status) ||
      b.id.localeCompare(a.id, "en", { numeric: true }),
  )[0];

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
