import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LogView } from "@components/atoms/LogView";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { getGetJobLogUrl, JobDetail, JobResult } from "@generated/api";
import { useI18n } from "@i18n";
import { useJobLog } from "../hooks/useJobLog";

interface JobLogProps {
  job: JobDetail;
}

/** The log of one job. It grows while the job runs. */
export function JobLog({ job }: JobLogProps) {
  const { t } = useI18n();
  const { log, failed } = useJobLog(job.id);
  const running = job.result === JobResult.RUNNING;
  return (
    <Card>
      <Col gap="md">
        <Row>
          <Text size="lg">{t.log.heading}</Text>
          {(log || job.hasLog) && (
            <Text size="sm">
              <a href={getGetJobLogUrl(job.id)} target="_blank" rel="noreferrer">
                {t.log.whole}
              </a>
            </Text>
          )}
        </Row>
        {job.logIncomplete && <Text color="muted">{t.log.incomplete}</Text>}
        {failed && <Text color="muted">{log ? t.state.stale : t.state.loadFailed}</Text>}
        {log && <LogView text={log} />}
        {!log && !failed && (
          <Text color="muted">
            {job.hasLog ? t.state.loading : running ? t.log.waiting : t.log.gone}
          </Text>
        )}
        {!log && !job.hasLog && !running && job.jobUrl && (
          <Text size="sm">
            <a href={job.jobUrl} target="_blank" rel="noreferrer">
              {t.table.openRun}
            </a>
          </Text>
        )}
      </Col>
    </Card>
  );
}
