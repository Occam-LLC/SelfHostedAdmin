import { Link } from "wouter";
import { RemovedRunner, Runner } from "@generated/api";
import { runnerHref } from "@utils/jobFilter";

interface RunnerNameProps {
  runnerId: string;
  runners: Runner[];
  removed: RemovedRunner[];
}

/** The name of the runner of a job. One that was removed has no screen to open. */
export function RunnerName({ runnerId, runners, removed }: RunnerNameProps) {
  const runner = runners.find(({ id }) => id === runnerId);
  if (runner) return <Link href={runnerHref(runnerId)}>{runner.name}</Link>;
  return removed.find(({ id }) => id === runnerId)?.name ?? runnerId;
}
