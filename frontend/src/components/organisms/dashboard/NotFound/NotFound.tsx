import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Text } from "@components/atoms/Text";
import { useI18n } from "@i18n";

interface NotFoundProps {
  /** The list that has what does exist. */
  list: { href: string; name: "overview" | "jobs" | "runners" };
}

/** Shown for a URL that names nothing. */
export function NotFound({ list }: NotFoundProps) {
  const { t } = useI18n();
  return (
    <Card>
      <Col>
        <Text>{t.state.notFound}</Text>
        <Text size="sm">
          <Link href={list.href}>{t.state.open(t.nav[list.name])}</Link>
        </Text>
      </Col>
    </Card>
  );
}
