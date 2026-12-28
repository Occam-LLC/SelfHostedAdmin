import { Link, useSearchParams } from "wouter";
import { Card } from "@components/atoms/Card";
import { Col } from "@components/atoms/Col";
import { Pager } from "@components/atoms/Pager";
import { Row } from "@components/atoms/Row";
import { Text } from "@components/atoms/Text";
import { HistoryGap, JobTable } from "@components/organisms/job";
import { useI18n } from "@i18n";
import {
  filterJobs,
  filterJobsAsOf,
  jobsHref,
  lastChange,
  readFilter,
  writeFilter,
} from "@utils/jobFilter";
import { groupByType } from "@utils/jobStats";
import { paginate } from "@utils/paginate";
import { DataGate } from "../DataGate";
import { FilterBar } from "../FilterBar";

/** Every job, a page at a time. The URL holds the conditions and the page. */
export function Jobs() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const wanted = Number(params.get("page"));
        // later pages stay as they were when they were opened, or new jobs would push rows along
        const at = (wanted > 1 && Number(params.get("at"))) || null;
        const matched = at ? filterJobsAsOf(jobs, filter, at) : filterJobs(jobs, filter, now);
        const newer = at
          ? filterJobs(jobs, filter, now).filter((job) => Date.parse(job.startedAt) > at).length
          : 0;
        const { page, pages, items, from, to } = paginate(matched, wanted);
        return (
          <>
            <FilterBar
              filter={filter}
              // other conditions start over at the first page
              onChange={(next) => setParams(writeFilter(next), { replace: true })}
              runners={runners}
              types={groupByType(jobs, now)}
            />
            <Card>
              <Col gap="md">
                <Row>
                  <Text size="lg">{t.table.range(matched.length, from, to)}</Text>
                  {newer > 0 && (
                    <Text size="sm">
                      <Link href={jobsHref(filter)}>{t.table.newer(newer)}</Link>
                    </Text>
                  )}
                </Row>
                <HistoryGap
                  runners={runners.filter(({ id }) => !filter.runnerId || id === filter.runnerId)}
                />
                <JobTable jobs={items} runners={runners} now={now} />
                {pages > 1 && (
                  <Pager
                    page={page}
                    pages={pages}
                    labels={t.pager}
                    onChange={(next) => {
                      const changed = writeFilter(filter);
                      if (next > 1) {
                        changed.set("page", String(next));
                        changed.set("at", String(at ?? lastChange(jobs)));
                      }
                      setParams(changed);
                      window.scrollTo(0, 0);
                    }}
                  />
                )}
              </Col>
            </Card>
          </>
        );
      }}
    </DataGate>
  );
}
