import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { useStorage } from "@components/organisms/runner";
import {
  Operation,
  Runner,
  RunnerGroup,
  RunnerManagement,
  RunnerStatus,
  useGetSystem,
} from "@generated/api";
import { useI18n } from "@i18n";
import { formatBytes } from "@utils/format";
import { isScaling, isTargetOccupied, planRemoval } from "@utils/operations";
import { OperationLine } from "../OperationLine";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

interface GroupTableProps {
  management: RunnerManagement;
  runners: Runner[];
}

/** How many jobs each group of runners takes at once, and the controls to change that. */
export function GroupTable({ management, runners }: GroupTableProps) {
  const { t } = useI18n();
  const { groups, operations, isConnected, maxParallelism } = management;
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.parallelism.heading}</Text>
        {!isConnected && (
          <Row justify="start" wrap>
            <Text color="muted">{t.parallelism.notConnected}</Text>
            <Link href="/settings">{t.gitHub.connect}</Link>
          </Row>
        )}
        {isConnected && groups.length === 0 && <Text color="muted">{t.state.noRunners}</Text>}
        {groups.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>{t.runner.target}</th>
                <th>{t.parallelism.heading}</th>
                <th>{t.runnerStatus.BUSY}</th>
                <th>{t.parallelism.labels}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <GroupRows
                  key={group.runnerIds.join()}
                  group={group}
                  runners={runners.filter(({ id }) => group.runnerIds.includes(id))}
                  operations={operations}
                  max={maxParallelism}
                />
              ))}
            </tbody>
          </Table>
        )}
      </Col>
    </Card>
  );
}

interface GroupRowsProps {
  group: RunnerGroup;
  runners: Runner[];
  operations: Operation[];
  max: number;
}

function GroupRows({ group, runners, operations, max }: GroupRowsProps) {
  const { t } = useI18n();
  const [wanted, setWanted] = useState<number | null>(null);
  const { scale } = useManagement();
  const count = group.runnerIds.length;
  const operation = operations.find((item) => isScaling(item, group));
  // a resize that is going on can be redirected; any other change has to end first
  const isLocked = !operation && isTargetOccupied(operations, group.gitHubUrl);
  const shown = wanted ?? count;
  const countOf = (status: RunnerStatus) =>
    runners.filter((runner) => runner.status === status).length;
  const stopped = countOf(RunnerStatus.STOPPED);

  const apply = () =>
    scale.mutate(
      {
        data: {
          gitHubUrl: group.gitHubUrl,
          customLabels: group.customLabels,
          runnerGroupId: group.runnerGroupId,
          parallelism: shown,
        },
      },
      { onSuccess: () => setWanted(null) },
    );

  return (
    <>
      <tr>
        <td>{new URL(group.gitHubUrl).pathname.slice(1)}</td>
        <td>
          {group.labels ? (
            <Row justify="start">
              <Button
                aria-label={t.parallelism.decrease}
                disabled={isLocked || shown <= 1}
                onClick={() => setWanted(shown - 1)}
              >
                −
              </Button>
              <Text>
                {stopped && wanted === null ? t.parallelism.stopped(count, stopped) : shown}
              </Text>
              <Button
                aria-label={t.parallelism.increase}
                disabled={isLocked || shown >= max}
                onClick={() => setWanted(shown + 1)}
              >
                +
              </Button>
            </Row>
          ) : (
            <Text size="sm">
              {group.error ? t.problem[group.error.code] : t.parallelism.unregistered}
            </Text>
          )}
        </td>
        <td>{countOf(RunnerStatus.BUSY)}</td>
        <td>{group.labels?.join(", ") ?? "—"}</td>
      </tr>
      {wanted !== null && wanted !== (operation?.target ?? count) && (
        <tr>
          <td colSpan={4}>
            <Row wrap>
              <Text size="sm">
                <ChangeNote runners={runners} count={count} wanted={wanted} />
              </Text>
              <Row>
                <Button kind="primary" disabled={scale.isPending} onClick={apply}>
                  {t.parallelism.apply(wanted)}
                </Button>
                <Button onClick={() => setWanted(null)}>{t.operation.cancel}</Button>
              </Row>
            </Row>
            <ProblemText error={scale.error} />
          </td>
        </tr>
      )}
      {operation && (
        <tr>
          <td colSpan={4}>
            <OperationLine operation={operation} />
          </td>
        </tr>
      )}
    </>
  );
}

/** What a change would take: the disk space for more runners, or the runners that go. */
function ChangeNote({
  runners,
  count,
  wanted,
}: {
  runners: Runner[];
  count: number;
  wanted: number;
}) {
  const { t } = useI18n();
  const storage = useStorage();
  const system = useGetSystem().data?.data;
  if (wanted < count) {
    const names = planRemoval(runners, count - wanted).map(({ name }) => name);
    return t.parallelism.removes(names.join(", "));
  }
  if (!system) return null;
  const largest = Math.max(0, ...runners.map(({ id }) => storage.totalOf(id) ?? 0));
  const free = formatBytes(system.diskTotalBytes - system.diskUsedBytes);
  return t.parallelism.needs(free, largest ? formatBytes(largest) : "—");
}
