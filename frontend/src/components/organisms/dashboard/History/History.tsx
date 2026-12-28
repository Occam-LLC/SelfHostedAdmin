import { useSearchParams } from "wouter";
import { Col } from "@components/atoms/Col";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { JobHistory } from "@components/organisms/job";
import { JobResult } from "@generated/api";
import { useI18n } from "@i18n";
import { Period, periodStart } from "@utils/jobStats";
import { oneOf } from "@utils/oneOf";
import { DataGate } from "../DataGate";

const ALL = "ALL";

/** Every job, narrowed by period and result. The URL holds both, so they survive a reload. */
export function History() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const period = oneOf(Object.values(Period), params.get("period"), Period.Week);
  const result = oneOf([ALL, ...Object.values(JobResult)], params.get("result"), ALL);
  const setParam = (name: "period" | "result", value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(name, value);
        return next;
      },
      { replace: true },
    );
  const periodOptions = Object.values(Period).map((value) => ({ value, label: t.period[value] }));
  const resultOptions: { value: JobResult | typeof ALL; label: string }[] = [
    { value: ALL, label: t.history.all },
    ...Object.values(JobResult).map((value) => ({ value, label: t.jobResult[value] })),
  ];
  return (
    <DataGate>
      {({ jobs, now }) => {
        const from = periodStart(period, now);
        const results = new Set<JobResult | typeof ALL>([result]);
        const matched = jobs
          .filter((job) => Date.parse(job.startedAt) >= from)
          .filter((job) => results.has(ALL) || results.has(job.result));
        return (
          <>
            <Col>
              <SegmentedControl
                options={periodOptions}
                value={period}
                onChange={(value) => setParam("period", value)}
              />
              <SegmentedControl
                options={resultOptions}
                value={result}
                onChange={(value) => setParam("result", value)}
              />
            </Col>
            <JobHistory title={t.table.count(matched.length)} jobs={matched} now={now} />
          </>
        );
      }}
    </DataGate>
  );
}
