import { RunnerDetail } from "@components/organisms/dashboard";

interface RunnerPageProps {
  runnerId: string;
}

export function RunnerPage({ runnerId }: RunnerPageProps) {
  return <RunnerDetail runnerId={runnerId} />;
}
