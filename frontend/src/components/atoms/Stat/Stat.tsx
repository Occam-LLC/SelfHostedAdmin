import { Card } from "@components/atoms/Card";
import { CardLink } from "@components/atoms/CardLink";
import { Col } from "@components/atoms/Col";
import { Text } from "@components/atoms/Text";

interface StatProps {
  label: string;
  value: string;
  note?: string;
  /** Where the things behind the number are listed. */
  href?: string;
}

/** A headline number. */
export function Stat({ label, value, note = "", href }: StatProps) {
  const card = (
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
  return href ? <CardLink href={href}>{card}</CardLink> : card;
}
