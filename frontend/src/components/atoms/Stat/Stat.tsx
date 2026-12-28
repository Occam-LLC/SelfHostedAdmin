import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Text } from "@components/atoms/Text";

interface StatProps {
  label: string;
  value: string;
  note?: string;
}

/** A headline number. */
export function Stat({ label, value, note = "" }: StatProps) {
  return (
    <Card>
      <Col gap="xs">
        <Text size="sm" color="muted">
          {label}
        </Text>
        <Text size="xl">{value}</Text>
        <Text size="sm" color="muted">
          {note || "\u00a0"}
        </Text>
      </Col>
    </Card>
  );
}
