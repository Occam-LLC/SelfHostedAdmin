import { useSearchParams } from "wouter";
import { HourChart, JobChart, JobSummary, JobTypeTable } from "@components/organisms/job";
import { filterJobs, readFilter, resolveRunner, writeFilter } from "@utils/jobFilter";
import { presenceOf } from "@utils/jobStats";
import { DataGate } from "../DataGate";
import { FilterBar } from "../FilterBar";

/** Which kinds of job are slow or fail, and when the runners are busy. */
export function Insights() {
  const [params, setParams] = useSearchParams();
  // only the conditions this screen shows
  const asked = { ...readFilter(params), result: null, type: null };
  return (
    <DataGate>
      {({ runners, removed, jobs, now }) => {
        const all = [...runners, ...removed];
        const filter = resolveRunner(asked, all);
        const matched = filterJobs(jobs, filter, now);
        return (
          <>
            <FilterBar
              filter={filter}
              onChange={(next) => setParams(writeFilter(next), { replace: true })}
              runners={all}
            />
            <JobSummary
              jobs={jobs}
              filter={filter}
              runners={presenceOf(
                all.filter(({ id }) => !filter.runnerId || id === filter.runnerId),
              )}
              now={now}
            />
            <JobTypeTable jobs={jobs} filter={filter} now={now} />
            <JobChart jobs={matched} period={filter.period} now={now} />
            <HourChart jobs={matched} now={now} />
          </>
        );
      }}
    </DataGate>
  );
}
