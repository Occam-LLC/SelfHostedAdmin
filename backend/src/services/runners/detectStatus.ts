import { join } from "node:path";
import { RunnerStatus } from "../../schemas/runner";

/** Derives a runner's status from the processes started out of its install directory. */
export function detectStatus(directory: string, commandLines: string[]) {
  const isRunning = (program: string) => {
    // after the runner has updated itself, bin is a link to bin.<version>, and a job runs from there
    const start = join(directory, "bin");
    return commandLines.some(
      (line) =>
        line.startsWith(start) &&
        /^(\.[^/]+)?\/([\w.]+) /.exec(line.slice(start.length))?.[2] === program,
    );
  };
  if (isRunning("Runner.Worker")) return RunnerStatus.Busy;
  return isRunning("Runner.Listener") ? RunnerStatus.Idle : RunnerStatus.Stopped;
}
