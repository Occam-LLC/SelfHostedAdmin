import { useListJobs, useListRunners } from "@generated/api";

/** Runners and their job history, refreshed while the page is open. */
export function useDashboard() {
  const runners = useListRunners({ query: { refetchInterval: 3000 } });
  const jobs = useListJobs({ query: { refetchInterval: 5000 } });
  return {
    runners: runners.data?.data.runners,
    removed: runners.data?.data.removed,
    jobs: jobs.data?.data.jobs,
    failed: !!(runners.error || jobs.error),
  };
}
