import { useListJobs, useListRunners } from "@generated/api";
import { sortRunners } from "@utils/sortRunners";

/** Runners and their job history, refreshed while the page is open. */
export function useDashboard() {
  const runners = useListRunners({ query: { refetchInterval: 3000 } });
  const jobs = useListJobs({ query: { refetchInterval: 5000 } });
  return {
    // in the order of the sidebar
    runners: runners.data && sortRunners(runners.data.data.runners),
    creating: runners.data?.data.creating,
    removed: runners.data?.data.removed,
    jobs: jobs.data?.data.jobs,
    failed: !!(runners.error || jobs.error),
  };
}
