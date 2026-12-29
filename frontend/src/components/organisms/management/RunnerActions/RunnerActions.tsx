import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@components/atoms/Button";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { Runner, RunnerAction, RunnerStatus, useListRunners } from "@generated/api";
import { useI18n } from "@i18n";
import { isOccupied } from "@utils/operations";
import { OperationLine } from "../OperationLine";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

/** Starts, stops, restarts and deletes one runner. */
export function RunnerActions({ runner }: { runner: Runner }) {
  const { t } = useI18n();
  const [, navigate] = useLocation();
  const [isDeleting, setDeleting] = useState(false);
  const { management, change } = useManagement();
  const runners = useListRunners().data?.data.runners;
  if (!management) return null;
  const { operations, isConnected } = management;
  const own = operations.filter(({ runnerId }) => runnerId === runner.id);
  const isLocked = isOccupied(operations, runner) || change.isPending;
  const couldNotDelete = own.some(({ kind, error }) => kind === "DELETE" && error);
  const isLast = runners?.every(
    ({ id, gitHubUrl }) => id === runner.id || gitHubUrl !== runner.gitHubUrl,
  );
  const run = (kind: RunnerAction, onSuccess?: () => void) =>
    change.mutate({ runnerId: runner.id, data: { kind } }, { onSuccess });
  return (
    <Col gap="md">
      <Row justify="start" wrap>
        {runner.status === RunnerStatus.STOPPED ? (
          <Button kind="primary" disabled={isLocked} onClick={() => run(RunnerAction.START)}>
            {t.action.start}
          </Button>
        ) : (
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
        {runner.status === RunnerStatus.BUSY && (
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
            {[t.action.confirm(runner.name), isLast && t.action.last].filter(Boolean).join(" ")}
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
