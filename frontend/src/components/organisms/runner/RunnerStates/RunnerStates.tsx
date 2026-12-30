import { Badge } from "@components/atoms/Badge";
import { Row } from "@components/atoms/Row";
import { runnerStatuses } from "@configs/runnerStatuses";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { countInstances, STATUS_ORDER } from "@utils/instances";

/** How much of the parallelism of a runner is in use, waits for jobs or is stopped. */
export function RunnerStates({ runner }: { runner: Runner }) {
  const { t } = useI18n();
  const states = STATUS_ORDER.map((status) => ({ status, count: countInstances(runner, status) }));
  // the parallelism is the one being worked towards
  const creating = runner.parallelism - runner.instances.length;
  return (
    <Row justify="start" gap="xs">
      {states
        .filter(({ count }) => count > 0)
        .map(({ status, count }) => (
          <Badge key={status} color={runnerStatuses[status].color}>
            {`${t.runnerStatus[status]} ${count}`}
          </Badge>
        ))}
      {creating > 0 && <Badge color="active">{`${t.runner.creating} ${creating}`}</Badge>}
    </Row>
  );
}
