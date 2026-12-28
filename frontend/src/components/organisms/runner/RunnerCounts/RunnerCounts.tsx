import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { CardLink } from "@components/atoms/CardLink";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { runnerStatuses } from "@configs/runnerStatuses";
import { Runner, RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";

interface RunnerCountsProps {
  runners: Runner[];
}

const order = [RunnerStatus.BUSY, RunnerStatus.IDLE, RunnerStatus.STOPPED];

/** How many runners are in each state. Each count opens the list of those runners. */
export function RunnerCounts({ runners }: RunnerCountsProps) {
  const { t } = useI18n();
  return (
    <Card>
      <Row wrap>
        <Text size="lg">{t.nav.runners}</Text>
        <Row justify="start" wrap>
          {order.map((status) => (
            <CardLink key={status} href={`/runners?status=${status}`}>
              <Badge color={runnerStatuses[status].color}>
                {`${t.runnerStatus[status]} ${runners.filter((runner) => runner.status === status).length}`}
              </Badge>
            </CardLink>
          ))}
        </Row>
      </Row>
    </Card>
  );
}
