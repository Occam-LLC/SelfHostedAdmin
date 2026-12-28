import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Row } from "@components/atoms/Row";
import { StackedBars } from "@components/atoms/StackedBars";
import { Text } from "@components/atoms/Text";
import { JobRecord } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDateTime } from "@utils/format";
import { bucketJobs, Period } from "@utils/jobStats";

interface JobChartProps {
  jobs: JobRecord[];
  period: Period;
  now: number;
}

const axis = {
  DAY: { every: 3, byHour: true },
  WEEK: { every: 1, byHour: false },
  MONTH: { every: 5, byHour: false },
} as const satisfies Record<Period, object>;

/** How many jobs ran over time, split by how they ended. */
export function JobChart({ jobs, period, now }: JobChartProps) {
  const { locale, t } = useI18n();
  const { every, byHour } = axis[period];
  const label = (date: Date) =>
    byHour ? t.chart.hour(date.getHours()) : `${date.getMonth() + 1}/${date.getDate()}`;
  const columns = bucketJobs(jobs, period, now).map((bucket, index) => ({
    key: bucket.start,
    label: index % every ? "" : label(new Date(bucket.start)),
    detail: [
      formatDateTime(bucket.start, locale),
      t.table.count(bucket.succeeded + bucket.failed + bucket.other),
      `${t.chart.succeeded} ${bucket.succeeded}`,
      `${t.chart.failed} ${bucket.failed}`,
      `${t.chart.other} ${bucket.other}`,
    ].join("\n"),
    segments: [
      { color: "muted" as const, value: bucket.other },
      { color: "bad" as const, value: bucket.failed },
      { color: "ok" as const, value: bucket.succeeded },
    ],
  }));
  return (
    <Card>
      <Col gap="md">
        <Col gap="xs">
          <Text size="lg">{t.chart.overTime}</Text>
          <Row justify="start">
            <Badge color="ok">{t.chart.succeeded}</Badge>
            <Badge color="bad">{t.chart.failed}</Badge>
            <Badge color="muted">{t.chart.other}</Badge>
          </Row>
        </Col>
        <StackedBars columns={columns} />
      </Col>
    </Card>
  );
}
