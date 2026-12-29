import { Card } from "@components/atoms/Card";
import { CardLink } from "@components/atoms/CardLink";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { runnerHref } from "@utils/jobFilter";
import { RunnerStates } from "../RunnerStates";

/** The state of every runner in one line each, which opens the runner. */
export function RunnerOverview({ runners }: { runners: Runner[] }) {
  const { t } = useI18n();
  return (
    <Card>
      <Col>
        <Text size="lg">{t.nav.runners}</Text>
        {runners.length === 0 && <Text color="muted">{t.state.noRunners}</Text>}
        {runners.map((runner) => (
          <CardLink key={runner.id} href={runnerHref(runner.id)}>
            <Row>
              <Text>{runner.name}</Text>
              <RunnerStates runner={runner} />
            </Row>
          </CardLink>
        ))}
      </Col>
    </Card>
  );
}
