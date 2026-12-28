import { join } from "node:path";
import { RunnerStatus } from "../../schemas/runner";

/** Derives a runner's status from the processes started out of its install directory. */
export function detectStatus(directory: string, commandLines: string[]) {
  const isRunning = (program: string) => {
    const path = join(directory, "bin", program);
    return commandLines.some((line) => line.startsWith(`${path} `));
  };
  if (isRunning("Runner.Worker")) return RunnerStatus.Busy;
  return isRunning("Runner.Listener") ? RunnerStatus.Idle : RunnerStatus.Stopped;
}
