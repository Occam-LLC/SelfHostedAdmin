import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { StackedBars } from "@components/atoms/StackedBars";
import { Text } from "@components/atoms/Text";
import { JobRecord } from "@generated/api";
import { useI18n } from "@i18n";
import { jobsByHour } from "@utils/jobStats";

interface HourChartProps {
  jobs: JobRecord[];
  now: number;
}

/** The hours of the day in which jobs tend to start. */
export function HourChart({ jobs, now }: HourChartProps) {
  const { t } = useI18n();
  const columns = jobsByHour(jobs, now).map(({ hour, succeeded, failed, other }) => ({
    key: hour,
    label: hour % 3 ? "" : t.chart.hour(hour),
    detail: [
      t.chart.hour(hour),
      t.table.count(succeeded + failed + other),
      `${t.chart.succeeded} ${succeeded}`,
      `${t.chart.failed} ${failed}`,
      `${t.chart.other} ${other}`,
    ].join("\n"),
    segments: [
      { color: "muted" as const, value: other },
      { color: "bad" as const, value: failed },
      { color: "ok" as const, value: succeeded },
    ],
  }));
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.chart.byHour}</Text>
        <StackedBars columns={columns} />
      </Col>
    </Card>
  );
}
