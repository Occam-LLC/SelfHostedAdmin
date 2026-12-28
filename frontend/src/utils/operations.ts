import { ApiError } from "@configs/apiFetch";
import {
  Operation,
  OperationError,
  OperationErrorCode,
  OperationKind,
  Runner,
  RunnerGroup,
  RunnerStatus,
} from "@generated/api";

const normalize = (labels: string[]) =>
  labels
    .map((label) => label.toLowerCase())
    .sort()
    .join(",");

/** Whether an operation changes the number of runners in a group. */
export const isScaling = (operation: Operation, group: RunnerGroup) =>
  operation.kind === OperationKind.SCALE &&
  group.labels !== null &&
  operation.gitHubUrl.toLowerCase() === group.gitHubUrl.toLowerCase() &&
  normalize(operation.customLabels ?? []) === normalize(group.customLabels) &&
  // GitHub's default group has the id 1
  (operation.runnerGroupId ?? 1) === (group.runnerGroupId ?? 1);

/** Whether an operation that has not failed keeps a runner from being changed. */
export const isOccupied = (operations: Operation[], runner: Runner) =>
  operations.some(
    (operation) =>
      !operation.error &&
      (operation.runnerId === runner.id ||
        (operation.kind === OperationKind.SCALE &&
          operation.gitHubUrl.toLowerCase() === runner.gitHubUrl.toLowerCase())),
  );

/** Whether any operation that has not failed works on the runners registered to an address. */
export const isTargetOccupied = (operations: Operation[], gitHubUrl: string) =>
  operations.some(
    (operation) =>
      !operation.error && operation.gitHubUrl.toLowerCase() === gitHubUrl.toLowerCase(),
  );

const removalOrder: RunnerStatus[] = [RunnerStatus.STOPPED, RunnerStatus.IDLE, RunnerStatus.BUSY];

/** The runners that go when a group shrinks by `count`, in the order the server removes them. */
export const planRemoval = (runners: Runner[], count: number) =>
  runners
    .toSorted(
      (a, b) =>
        removalOrder.indexOf(a.status) - removalOrder.indexOf(b.status) || b.agentId - a.agentId,
    )
    .slice(0, count);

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
