import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Text } from "@components/atoms/Text";
import { Operation } from "@generated/api";
import { useI18n } from "@i18n";
import { OperationLine } from "../OperationLine";

/** Changes that are going on or have failed. Nothing when there are none. */
export function OperationList({ operations }: { operations: Operation[] }) {
  const { t } = useI18n();
  if (operations.length === 0) return null;
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.operation.heading}</Text>
        {operations.map((operation) => (
          <OperationLine key={operation.id} operation={operation} />
        ))}
      </Col>
    </Card>
  );
}
