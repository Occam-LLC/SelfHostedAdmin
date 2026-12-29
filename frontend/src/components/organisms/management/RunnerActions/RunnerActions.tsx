import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@components/atoms/Button";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { Runner, RunnerAction, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { countInstances, instanceLabel } from "@utils/instances";
import { isOccupied } from "@utils/operations";
import { OperationLine } from "../OperationLine";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

/** Starts, stops, restarts and deletes a runner with everything that belongs to it. */
export function RunnerActions({ runner }: { runner: Runner }) {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [isDeleting, setDeleting] = useState(false);
  const { management, change } = useManagement();
  if (!management) return null;
  const { operations, isConnected } = management;
  // the changes of the parallelism are shown next to it
  const own = operations.filter(
    ({ runnerId, parallelism }) => runnerId === runner.id && parallelism === null,
  );
  const stopped = countInstances(runner, RunnerStatus.STOPPED);
  const isLocked = isOccupied(operations, runner) || change.isPending;
  const couldNotDelete = own.some(({ kind, error }) => kind === "DELETE" && error);
  const run = (kind: RunnerAction, onSuccess?: () => void) =>
    change.mutate({ runnerId: runner.id, data: { kind } }, { onSuccess });
  return (
    <Col gap="md">
      <Row justify="start" wrap>
        {stopped > 0 && (
          <Button kind="primary" disabled={isLocked} onClick={() => run(RunnerAction.START)}>
            {t.action.start}
          </Button>
        )}
        {stopped < runner.instances.length && (
          <>
            <Button disabled={isLocked} onClick={() => run(RunnerAction.STOP)}>
              {t.action.stop}
            </Button>
            <Button disabled={isLocked} onClick={() => run(RunnerAction.RESTART)}>
              {t.action.restart}
            </Button>
          </>
        )}
        <Button
          kind="danger"
          disabled={isLocked || !isConnected || isDeleting}
          onClick={() => setDeleting(true)}
        >
          {t.action.delete}
        </Button>
        {countInstances(runner, RunnerStatus.BUSY) > 0 && (
          <Text size="sm" color="muted">
            {t.action.afterJob}
          </Text>
        )}
        {!isConnected && (
          <Text size="sm" color="muted">
            {t.action.connectToDelete}
          </Text>
        )}
      </Row>
      {isDeleting && (
        <Row wrap>
          <Text size="sm">
            {t.action.confirm(runner.name, runner.instances.map(instanceLabel).join(", "))}
          </Text>
          <Row>
            <Button
              kind="danger"
              disabled={isLocked}
              // the list shows how the removal goes on
              onClick={() => run(RunnerAction.DELETE, () => navigate("/runners"))}
            >
              {t.action.delete}
            </Button>
            <Button onClick={() => setDeleting(false)}>{t.operation.cancel}</Button>
          </Row>
        </Row>
      )}
      <ProblemText error={change.error} />
      {couldNotDelete && (
        <Row wrap>
          <Text size="sm">{t.action.forgetNote}</Text>
          <Button
            kind="danger"
            disabled={isLocked}
            onClick={() => run(RunnerAction.FORGET, () => navigate("/runners"))}
          >
            {t.action.forget}
          </Button>
        </Row>
      )}
      {own.map((operation) => (
        <OperationLine key={operation.id} operation={operation} />
      ))}
    </Col>
  );
}
