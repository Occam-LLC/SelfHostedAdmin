import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { CardLink } from "@components/atoms/CardLink";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { useManagement } from "@components/organisms/management";
import { JobRecord, Runner, useGetSystem } from "@generated/api";
import { Dictionary, useI18n } from "@i18n";
import { Alert, AlertKind, findAlerts } from "@utils/alerts";
import { formatDuration } from "@utils/format";

interface AlertListProps {
  runners: Runner[];
  jobs: JobRecord[];
  now: number;
}

const severities = {
  CRITICAL: { label: "critical", color: "bad" },
  WARNING: { label: "warning", color: "warn" },
} as const;

/** Problems that need the owner, or a note that there are none. */
export function AlertList({ runners, jobs, now }: AlertListProps) {
  const { t } = useI18n();
  const system = useGetSystem({ query: { refetchInterval: 5000 } });
  const { management } = useManagement();
  const alerts = findAlerts(runners, jobs, system.data?.data, now, management);

  return (
    <Card>
      <Col>
        {!system.data && (
          // without it, a full disk would go unnoticed
          <Text color="muted">
            {`${t.nav.machine}: ${system.error ? t.state.loadFailed : t.state.loading}`}
          </Text>
        )}
        {alerts.length === 0 && system.data && (
          <Row>
            <Text>{t.alerts.none}</Text>
            <Badge color="ok">{t.alerts.healthy}</Badge>
          </Row>
        )}
        {alerts.map((alert) => (
          <CardLink key={alert.key} href={alert.href}>
            <Row>
              <Text>{describe(alert, t)}</Text>
              <Badge color={severities[alert.severity].color}>
                {t.alerts[severities[alert.severity].label]}
              </Badge>
            </Row>
          </CardLink>
        ))}
      </Col>
    </Card>
  );
}

function describe(alert: Alert, t: Dictionary) {
  switch (alert.kind) {
    case AlertKind.Stopped:
      return alert.stopped === alert.total
        ? t.alerts.stopped(alert.runner)
        : t.alerts.partlyStopped(alert.runner, alert.stopped, alert.total);
    case AlertKind.Slow:
      return t.alerts.slow(alert.job, formatDuration(alert.usualMs, t.duration));
    case AlertKind.Failures:
      return t.alerts.failures(alert.count);
    case AlertKind.Disk:
      return t.alerts.disk;
    case AlertKind.Change:
      return t.alerts.change;
    case AlertKind.Unmanaged:
      return t.alerts.unmanaged;
  }
}
