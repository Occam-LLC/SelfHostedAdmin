import { Badge } from "@components/atoms/Badge";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Grid } from "@components/atoms/Grid";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { cacheOutcomes } from "@configs/cacheOutcomes";
import { stepResults } from "@configs/stepResults";
import { Job } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration } from "@utils/format";

interface JobProgressProps {
  job: NonNullable<Job>;
  now: number;
}

/** The steps a running job has reached and the caches it has looked up. */
export function JobProgress({ job, now }: JobProgressProps) {
  const { t } = useI18n();
  const caches = job.caches ?? [];
  return (
    <Grid min="card">
      <Card>
        <Col gap="md">
          <Text size="lg">{t.steps.heading}</Text>
          {job.steps.length === 0 && <Text color="muted">{t.steps.none}</Text>}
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
                      {formatDuration(
                        Math.max(
                          0,
                          (step.completedAt ? Date.parse(step.completedAt) : now) -
                            Date.parse(step.startedAt),
                        ),
                        t.duration,
                      )}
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
          {caches.length === 0 && <Text color="muted">{t.cache.none}</Text>}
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
