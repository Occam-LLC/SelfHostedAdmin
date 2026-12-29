import { Link } from "wouter";
import { Text } from "@components/atoms/Text";
import { JobRecord, RemovedRunner, Runner } from "@generated/api";
import { instanceLabel } from "@utils/instances";
import { runnerHref } from "@utils/jobFilter";

interface RunnerNameProps {
  job: Pick<JobRecord, "runnerId" | "instance">;
  runners: Pick<Runner, "id" | "name">[];
  removed: RemovedRunner[];
}

/** The runner of a job and which one of it ran the job. A removed runner has no screen to open. */
export function RunnerName({ job: { runnerId, instance }, runners, removed }: RunnerNameProps) {
  const runner = runners.find(({ id }) => id === runnerId);
  const known = runner ?? removed.find(({ id }) => id === runnerId);
  return (
    <>
      {runner ? <Link href={runnerHref(runnerId)}>{runner.name}</Link> : (known?.name ?? runnerId)}
      <Text size="sm" color="muted" title={instance.name}>
        {` / ${instanceLabel(instance)}`}
      </Text>
    </>
  );
}
