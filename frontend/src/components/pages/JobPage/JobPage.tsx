import { JobDetail } from "@components/organisms/dashboard";

interface JobPageProps {
  jobId: string;
}

export function JobPage({ jobId }: JobPageProps) {
  return <JobDetail jobId={jobId} />;
}
