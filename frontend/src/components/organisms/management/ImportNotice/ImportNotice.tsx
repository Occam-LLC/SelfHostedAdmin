import { Button } from "@components/atoms/Button";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { OperationKind, RunnerManagement } from "@generated/api";
import { useI18n } from "@i18n";
import { ProblemText } from "../ProblemText";
import { useManagement } from "../hooks/useManagement";

/** Offers to take over the runners that were set up by hand. Nothing when there are none. */
export function ImportNotice({ management }: { management: RunnerManagement }) {
  const { t } = useI18n();
  const { takeOver } = useManagement();
  const { unmanaged, operations } = management;
  if (unmanaged.length === 0) return null;
  const isRunning = operations.some(({ kind, error }) => kind === OperationKind.IMPORT && !error);
  return (
    <Card>
      <Col gap="md">
        <Row wrap>
          <Text size="lg">{t.takeOver.heading(unmanaged.length)}</Text>
          <Button
            kind="primary"
            disabled={isRunning || takeOver.isPending}
            onClick={() => takeOver.mutate()}
          >
            {t.takeOver.start}
          </Button>
        </Row>
        <Text size="sm">{unmanaged.map(({ name }) => name).join(", ")}</Text>
        <Text size="sm" color="muted">
          {t.takeOver.note}
        </Text>
        <ProblemText error={takeOver.error} />
      </Col>
    </Card>
  );
}
