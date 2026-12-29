import { Link } from "wouter";
import { Text } from "@components/atoms/Text";
import { RemovedRunner, Runner } from "@generated/api";
import { runnerHref } from "@utils/jobFilter";
import { shortenLabels } from "@utils/shortenLabels";

interface RunnerNameProps {
  runnerId: string;
  runners: Runner[];
  removed: RemovedRunner[];
}

/** The labels and the name of the runner of a job. One that was removed has no screen to open. */
export function RunnerName({ runnerId, runners, removed }: RunnerNameProps) {
  const runner = runners.find(({ id }) => id === runnerId);
  const known = runner ?? removed.find(({ id }) => id === runnerId);
  const labels = known?.customLabels;
  return (
    <>
      {labels && (
        <Text size="sm" color="muted" title={labels.join(", ") || undefined}>
          {shortenLabels(labels)} /{" "}
        </Text>
      )}
      {runner ? <Link href={runnerHref(runnerId)}>{runner.name}</Link> : (known?.name ?? runnerId)}
    </>
  );
}
