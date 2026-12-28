import { Badge } from "@components/atoms/Badge";
import { Button } from "@components/atoms/Button";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { Operation } from "@generated/api";
import { Dictionary, useI18n } from "@i18n";
import { useManagement } from "../hooks/useManagement";

/** What an operation does, to which runner or address. */
export function describeOperation(operation: Operation, t: Dictionary) {
  const address = new URL(operation.gitHubUrl).pathname.slice(1);
  // tells it from the other groups of the same address
  const labels = operation.customLabels?.length ? ` (${operation.customLabels.join(", ")})` : "";
  return operation.kind === "SCALE"
    ? t.operation.scale(`${address}${labels}`, operation.target ?? 0)
    : t.operation.kind[operation.kind](operation.runnerName ?? address);
}

/** How far a change has come, or why it stopped, with the way out of it. */
export function OperationLine({ operation }: { operation: Operation }) {
  const { t } = useI18n();
  const { retry, cancel } = useManagement();
  const { id: operationId, error, phase } = operation;
  // what the group is being resized with, not the group itself
  const subject = operation.kind === "SCALE" && operation.runnerName;
  return (
    <Row wrap>
      <Col gap="xs">
        <Text size="sm">
          {[describeOperation(operation, t), subject, t.operation.phase[phase]]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {error && (
          <>
            <Row justify="start">
              <Badge color="bad">{t.operation.failed}</Badge>
              <Text size="sm">{t.problem[error.code]}</Text>
            </Row>
            <Text size="sm" color="muted">
              {error.detail}
            </Text>
          </>
        )}
      </Col>
      <Row>
        {error && (
          <Button disabled={retry.isPending} onClick={() => retry.mutate({ operationId })}>
            {t.operation.retry}
          </Button>
        )}
        <Button disabled={cancel.isPending} onClick={() => cancel.mutate({ operationId })}>
          {error ? t.operation.dismiss : t.operation.cancel}
        </Button>
      </Row>
    </Row>
  );
}
