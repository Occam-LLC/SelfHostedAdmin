import { useI18n } from "@i18n";
import { useState } from "react";
import { Row } from "@components/atoms/Row";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { HourChart, JobChart, JobSummary, JobTypeTable } from "@components/organisms/job";
import { Period, periodStart } from "@utils/jobStats";
import { DataGate } from "../DataGate";

/** Which jobs are slow or fail, and when the runners are busy. */
export function Insights() {
  const { t } = useI18n();
  const options = Object.values(Period).map((value) => ({ value, label: t.period[value] }));
  const [period, setPeriod] = useState<Period>(Period.Week);
  return (
    <DataGate>
      {({ runners, jobs, now }) => {
        const from = periodStart(period, now);
        const matched = jobs.filter((job) => Date.parse(job.startedAt) >= from);
        return (
          <>
            <Row>
              <SegmentedControl options={options} value={period} onChange={setPeriod} />
            </Row>
            <JobSummary jobs={matched} runners={runners.length} from={from} now={now} />
            <JobTypeTable jobs={matched} now={now} />
            <JobChart jobs={matched} period={period} now={now} />
            <HourChart jobs={matched} now={now} />
          </>
        );
      }}
    </DataGate>
  );
}
