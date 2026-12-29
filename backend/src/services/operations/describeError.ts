import { CommandError } from "../../lib/runCommand";
import { GitHubError, NotConnectedError } from "../../gateways/gitHubApi";
import { OperationError, OperationErrorCode } from "../../schemas/operation";

export class DiskFullError extends Error {}
export class TimeoutError extends Error {}

/** Names the reason of a failure, so that the UI can explain it in the user's language. */
export function describeError(error: unknown): OperationError {
  const detail = error instanceof Error ? error.message : String(error);
  const code = () => {
    if (error instanceof NotConnectedError) return OperationErrorCode.NotConnected;
    if (error instanceof DiskFullError) return OperationErrorCode.DiskFull;
    if (error instanceof TimeoutError) return OperationErrorCode.Timeout;
    if (error instanceof GitHubError) {
      if (error.status === 401 || error.status === 403) return OperationErrorCode.Forbidden;
      if (error.status === 404) return OperationErrorCode.NotFound;
      if (error.status === 0) return OperationErrorCode.Unreachable;
    }
    return OperationErrorCode.Failed;
  };
  const isExpected =
    error instanceof CommandError ||
    error instanceof GitHubError ||
    error instanceof NotConnectedError;
  if (!isExpected) console.error(error);
  return { code: code(), detail };
}
