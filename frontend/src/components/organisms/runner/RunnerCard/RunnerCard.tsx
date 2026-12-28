import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Meter } from "@components/atoms/Meter";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { TrackBar } from "@components/atoms/TrackBar";
import { jobResults } from "@configs/jobResults";
import { runnerStatuses } from "@configs/runnerStatuses";
import { JobRecord, Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { formatElapsed } from "@utils/formatElapsed";
import { formatDateTime, formatDuration, formatPercent } from "@utils/format";
import { durationOf, summarize, usualDuration } from "@utils/jobStats";

interface RunnerCardProps {
  runner: Runner;
  /** This runner's job history. */
  jobs: JobRecord[];
  now: number;
}

const DAY = 24 * 3_600_000;

/** One runner: what it is doing now and how its last 24 hours went. */
export function RunnerCard({ runner, jobs, now }: RunnerCardProps) {
  const { locale, t } = useI18n();
  const job = runner.currentJob;
  const recent = jobs.filter((item) => Date.parse(item.startedAt) > now - DAY);
  const stats = summarize(recent, now);
  const elapsed = job ? Math.max(0, now - Date.parse(job.startedAt)) : 0;
  const usual = job ? usualDuration(jobs, job, now) : null;

  return (
    <Card>
      <Col gap="md">
        <Row>
          <Col gap="xs">
            <Text size="lg">{runner.name}</Text>
            <Text size="sm" color="muted">
              {`${new URL(runner.gitHubUrl).pathname.slice(1)} ・ v${runner.version ?? "—"}`}
            </Text>
          </Col>
          <Badge color={runnerStatuses[runner.status].color}>{t.runnerStatus[runner.status]}</Badge>
        </Row>

        <Col gap="xs">
          <Row>
            <Text>{job ? `${job.workflow} / ${job.name}` : t.runner.noJob}</Text>
            <Text size="lg">{job ? formatElapsed(0, elapsed) : "—"}</Text>
          </Row>
          <Meter ratio={usual ? elapsed / usual : 0} label={t.runner.progress} />
          <Row>
            <Text size="sm" color="muted">
              {job?.currentStep ? t.runner.step(job.stepCount, job.currentStep) : "—"}
            </Text>
            <Text size="sm" color="muted">
              {t.runner.usual(formatDuration(usual, t.duration))}
            </Text>
          </Row>
        </Col>

        <Col gap="xs">
          <TrackBar
            spans={recent.map((item) => {
              const start = (Date.parse(item.startedAt) - (now - DAY)) / DAY;
              return {
                key: item.startedAt,
                start,
                end: Math.min(1, start + durationOf(item, item.completedAt ? now : 0) / DAY),
                color: jobResults[item.result].color,
                detail: [
                  item.name,
                  t.jobResult[item.result],
                  formatDateTime(Date.parse(item.startedAt), locale),
                  formatDuration(durationOf(item, now), t.duration),
                ].join("\n"),
              };
            })}
          />
          <Row>
            <Text size="sm" color="muted">
              {t.runner.dayAgo}
            </Text>
            <Text size="sm" color="muted">
              {t.runner.now}
            </Text>
          </Row>
        </Col>

        {/* two fixed lines: four items on one line wrap in some languages and not in others */}
        <Col gap="xs">
          <Row>
            <Text size="sm">{t.runner.dayJobs(stats.total)}</Text>
            <Text size="sm">{t.runner.successRate(formatPercent(stats.successRate))}</Text>
          </Row>
          <Row>
            <Text size="sm">{t.runner.failed(stats.failed)}</Text>
            <Text size="sm">{t.runner.busyTime(formatDuration(stats.totalMs, t.duration))}</Text>
          </Row>
        </Col>
      </Col>
    </Card>
  );
}
