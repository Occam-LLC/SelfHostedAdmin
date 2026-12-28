import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Meter } from "@components/atoms/Meter";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { useGetSystem } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration, formatGigabytes } from "@utils/format";

/** Load of the machine the runners share. */
export function MachineStatus() {
  const { t } = useI18n();
  const { data, error } = useGetSystem({ query: { refetchInterval: 5000 } });
  if (!data) {
    return <Text color="muted">{error ? t.state.loadFailed : t.state.loading}</Text>;
  }
  const system = data.data;

  const meters = [
    {
      label: t.machine.cpu,
      value: t.machine.cores(system.loadAverage.toFixed(1), system.cpuCount),
      ratio: system.loadAverage / system.cpuCount,
    },
    {
      label: t.machine.memory,
      value: `${formatGigabytes(system.memoryUsedBytes)} / ${formatGigabytes(system.memoryTotalBytes)}`,
      ratio: system.memoryUsedBytes / system.memoryTotalBytes,
    },
    {
      label: t.machine.disk,
      value: `${formatGigabytes(system.diskUsedBytes)} / ${formatGigabytes(system.diskTotalBytes)}`,
      ratio: system.diskUsedBytes / system.diskTotalBytes,
    },
  ];

  return (
    <Card>
      <Col gap="md">
        {!!error && <Text color="muted">{t.state.stale}</Text>}
        <Row>
          <Text size="lg">{system.hostname}</Text>
          <Text size="sm" color="muted">
            {t.machine.uptime(formatDuration(system.uptimeSeconds * 1000, t.duration))}
          </Text>
        </Row>
        <Grid min="tile">
          {meters.map((meter) => (
            <Col key={meter.label} gap="xs">
              <Row>
                <Text size="sm" color="muted">
                  {meter.label}
                </Text>
                <Text size="sm">{meter.value}</Text>
              </Row>
              <Meter ratio={meter.ratio} label={meter.label} />
            </Col>
          ))}
        </Grid>
      </Col>
    </Card>
  );
}
