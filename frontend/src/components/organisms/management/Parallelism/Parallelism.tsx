import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Stepper } from "@components/atoms/Stepper";
import { Text } from "@components/atoms/Text";
import { InstanceTable } from "@components/organisms/runner";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { MAX_PARALLELISM } from "@utils/operations";
import { OperationLine } from "../OperationLine";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

interface ParallelismProps {
  runner: Runner;
  now: number;
}

/** How many jobs a runner takes at a time, the buttons to change that, and what each one does. */
export function Parallelism({ runner, now }: ParallelismProps) {
  const { t } = useI18n();
  const { management, resize } = useManagement();
  const own = management?.operations.filter(({ runnerId }) => runnerId === runner.id) ?? [];
  const isConnected = Boolean(management?.isConnected);
  // one that is being stopped or deleted has to finish that first
  const isLocked =
    !isConnected ||
    !runner.customLabels ||
    resize.isPending ||
    own.some(({ parallelism, error }) => parallelism === null && !error);
  const { parallelism } = runner;
  const set = (next: number) => resize.mutate({ runnerId: runner.id, data: { parallelism: next } });
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.parallelism.heading}</Text>
        <Row justify="start" gap="md" wrap>
          <Stepper
            value={parallelism}
            labels={t.parallelism}
            onDecrease={!isLocked && parallelism > 1 && (() => set(parallelism - 1))}
            onIncrease={!isLocked && parallelism < MAX_PARALLELISM && (() => set(parallelism + 1))}
          />
          <Text size="sm" color="muted">
            {t.parallelism.note}
          </Text>
        </Row>
        {management && !isConnected && (
          <Row justify="start" wrap>
            <Text color="muted">{t.parallelism.notConnected}</Text>
            <Link href="/settings">{t.gitHub.connect}</Link>
          </Row>
        )}
        {isConnected && !runner.customLabels && (
          <Row justify="start" wrap>
            <Text color="muted">{t.parallelism.unknownLabels}</Text>
            <Link href="/settings">{t.nav.settings}</Link>
          </Row>
        )}
        <ProblemText error={resize.error} />
        {own
          .filter((operation) => operation.parallelism !== null)
          .map((operation) => (
            <OperationLine key={operation.id} operation={operation} />
          ))}
        <InstanceTable runner={runner} now={now} />
      </Col>
    </Card>
  );
}
