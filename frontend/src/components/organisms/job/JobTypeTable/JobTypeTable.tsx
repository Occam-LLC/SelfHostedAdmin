import { Link } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { LinkRow } from "@components/atoms/LinkRow";
import { Meter } from "@components/atoms/Meter";
import { Table } from "@components/atoms/Table";
import { Text } from "@components/atoms/Text";
import { JobRecord } from "@generated/api";
import { useI18n } from "@i18n";
import { formatDuration, formatPercent } from "@utils/format";
import { filterJobs, JobFilter, jobsHref } from "@utils/jobFilter";
import { groupByType } from "@utils/jobStats";

interface JobTypeTableProps {
  jobs: JobRecord[];
  filter: Pick<JobFilter, "period" | "runnerId">;
  now: number;
}

/** Which kinds of job take the machine's time, and how often they fail. Each opens its jobs. */
export function JobTypeTable({ jobs, filter, now }: JobTypeTableProps) {
  const { t } = useI18n();
  const groups = groupByType(filterJobs(jobs, filter, now), now);
  const longest = groups[0]?.totalMs ?? 0;
  return (
    <Card>
      <Col gap="md">
        <Text size="lg">{t.table.byJob}</Text>
        {groups.length === 0 && <Text color="muted">{t.state.noJobs}</Text>}
        {groups.length > 0 && (
          <Table>
            <thead>
              <tr>
                <th>{t.table.job}</th>
                <th>{t.table.repository}</th>
                <th>{t.table.runs}</th>
                <th>{t.table.successRate}</th>
                <th>{t.table.median}</th>
                <th>{t.table.longest}</th>
                <th>{t.table.totalTime}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const href = jobsHref({ ...filter, type: group });
                return (
                  <LinkRow key={group.key} href={href}>
                    <td>
                      <Link href={href}>{`${group.workflow ?? "—"} / ${group.name}`}</Link>
                    </td>
                    <td>{group.repository ?? "—"}</td>
                    <td>{group.total}</td>
                    <td>{formatPercent(group.successRate)}</td>
                    <td>{formatDuration(group.medianMs, t.duration)}</td>
                    <td>{formatDuration(group.maxMs, t.duration)}</td>
                    <td>{formatDuration(group.totalMs, t.duration)}</td>
                    <td width="20%">
                      <Meter ratio={longest ? group.totalMs / longest : 0} label={t.table.share} />
                    </td>
                  </LinkRow>
                );
              })}
            </tbody>
          </Table>
        )}
      </Col>
    </Card>
  );
}
