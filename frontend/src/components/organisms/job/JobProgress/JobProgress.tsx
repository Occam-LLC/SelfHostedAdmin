import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { cacheOutcomes } from "@configs/cacheOutcomes";
import { stepResults } from "@configs/stepResults";
import { JobDetail, JobResult, StepResult } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration } from "@utils/format";

interface JobProgressProps {
  job: JobDetail;
  now: number;
}

/** The steps a job has reached and the caches it has looked up. */
export function JobProgress({ job, now }: JobProgressProps) {
  const { t } = useI18n();
  const running = job.result === JobResult.RUNNING;
  const caches = job.caches ?? [];
  return (
    <Grid min="card">
      <Card>
        <Col gap="md">
          <Text size="lg">{t.steps.heading}</Text>
          {job.steps.length === 0 && (
            <Text color="muted">{running ? t.steps.none : t.steps.gone}</Text>
          )}
          {job.steps.length > 0 && (
            <Table>
              <tbody>
                {job.steps.map((step, index) => (
                  // steps only get appended, and their names can repeat
                  <tr key={index}>
                    <td>
                      <Badge color={stepResults[step.result].color}>
                        {t.stepResult[step.result]}
                      </Badge>
                    </td>
                    <td width="100%">{step.name}</td>
                    <td>
                      {step.completedAt || step.result === StepResult.RUNNING
                        ? formatDuration(
                            Math.max(
                              0,
                              (step.completedAt ? Date.parse(step.completedAt) : now) -
                                Date.parse(step.startedAt),
                            ),
                            t.duration,
                          )
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Col>
      </Card>
      <Card>
        <Col gap="md">
          <Text size="lg">{t.cache.heading}</Text>
          {caches.length === 0 && (
            <Text color="muted">
              {running ? t.cache.none : job.caches ? t.cache.unused : t.cache.unrecorded}
            </Text>
          )}
          {caches.length > 0 && (
            <Table>
              <tbody>
                {caches.map((cache, index) => (
                  <tr key={index}>
                    <td>
                      <Badge color={cacheOutcomes[cache.outcome].color}>
                        {t.cache.outcome[cache.outcome]}
                      </Badge>
                    </td>
                    <td width="100%">{cache.key ?? t.cache.unnamed}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Col>
      </Card>
    </Grid>
  );
}
