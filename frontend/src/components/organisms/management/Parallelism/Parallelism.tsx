import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Stepper } from "@components/atoms/Stepper";
import { Text } from "@components/atoms/Text";
import { Runner, RunnerStatus, useGetRunnerGroup } from "@generated/api";
import { useI18n } from "@i18n";
import { isOccupied, pickRemoval } from "@utils/operations";
import { OperationLine } from "../OperationLine";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

interface ParallelismProps {
  runner: Runner;
  runners: Runner[];
}

/**
 * How many runners take the same jobs as this one, and the buttons to change that.
 * This one always stays: it is deleted with its own button.
 */
export function Parallelism({ runner, runners }: ParallelismProps) {
  const { t } = useI18n();
  const [removedId, setRemovedId] = useState<string | null>(null);
  const { management, change, addSame } = useManagement();
  const isConnected = Boolean(management?.isConnected);
  const { data, error, refetch } = useGetRunnerGroup(runner.id, {
    query: { enabled: isConnected, refetchInterval: 3000, retry: false },
  });
  if (!management) return null;
  const group = data?.status === 200 && isConnected && !error ? data.data : undefined;
  const { operations } = management;

  const members = runners.filter(({ id }) => group?.runnerIds.includes(id));
  const additions = operations.filter(({ id }) => group?.additionIds.includes(id));
  const isLeaving = ({ id }: Runner) =>
    operations.some(
      (operation) => operation.kind === "DELETE" && operation.runnerId === id && !operation.error,
    );
  const staying = members.filter((member) => !isLeaving(member));
  const stopped = staying.filter(({ status }) => status === RunnerStatus.STOPPED).length;
  const removable = pickRemoval(
    staying.filter((member) => member.id !== runner.id && !isOccupied(operations, member)),
  );
  const removed = staying.find(({ id }) => id === removedId);
  const shown = [
    ...additions,
    ...operations.filter(
      ({ kind, runnerId }) =>
        kind === "DELETE" && runnerId !== runner.id && members.some(({ id }) => id === runnerId),
    ),
  ];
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
        {isConnected && !group && !error && <Text color="muted">{t.state.loading}</Text>}
        <ProblemText error={error} />
        {group && (
          <>
            <Row justify="start" gap="md" wrap>
              <Stepper
                value={group.parallelism}
                labels={t.parallelism}
                onDecrease={removable && !removed && (() => setRemovedId(removable.id))}
                onIncrease={
                  !addSame.isPending &&
                  (() =>
                    addSame.mutate({ runnerId: runner.id }, { onSettled: () => void refetch() }))
                }
              />
              {stopped > 0 && (
                <Text size="sm" color="muted">
                  {t.parallelism.stopped(stopped)}
                </Text>
              )}
            </Row>
            <Text size="sm" color="muted">
              {t.parallelism.note(group.labels.join(", "))}
            </Text>
          </>
        )}
        {removed && (
          <Row wrap>
            <Text size="sm">
              {[
                t.action.confirm(removed.name),
                removed.status === RunnerStatus.BUSY && t.action.afterJob,
              ]
                .filter(Boolean)
                .join(" ")}
            </Text>
            <Row>
              <Button
                kind="danger"
                disabled={change.isPending}
                onClick={() =>
                  change.mutate(
                    { runnerId: removed.id, data: { kind: "DELETE" } },
                    { onSuccess: () => setRemovedId(null), onSettled: () => void refetch() },
                  )
                }
              >
                {t.action.delete}
              </Button>
              <Button onClick={() => setRemovedId(null)}>{t.operation.cancel}</Button>
            </Row>
          </Row>
        )}
        <ProblemText error={addSame.error ?? change.error} />
        {shown.map((operation) => (
          <OperationLine key={operation.id} operation={operation} />
        ))}
      </Col>
    </Card>
  );
}
