import { useI18n } from "@i18n";
import { ReactNode } from "react";
import { Col } from "@components/atoms/Col";
import { Text } from "@components/atoms/Text";
import { useNow } from "@components/organisms/runner";
import { CreatingRunner, JobRecord, RemovedRunner, Runner } from "@generated/api";
import { useDashboard } from "../hooks/useDashboard";

interface DataGateProps {
  children: (data: {
    runners: Runner[];
    /** Runners that are being added and are not there yet. */
    creating: CreatingRunner[];
    /** Runners that are gone, whose jobs are still listed. */
    removed: RemovedRunner[];
    jobs: JobRecord[];
    now: number;
  }) => ReactNode;
}

/** Renders its children once runners and jobs have loaded, and re-renders them every second. */
export function DataGate({ children }: DataGateProps) {
  const now = useNow();
  const { t } = useI18n();
  const { runners, creating, removed, jobs, failed } = useDashboard();

  if (!runners || !creating || !removed || !jobs) {
    return <Text color="muted">{failed ? t.state.loadFailed : t.state.loading}</Text>;
  }
  return (
    <Col gap="lg">
      {failed && <Text color="muted">{t.state.stale}</Text>}
      {children({ runners, creating, removed, jobs, now })}
    </Col>
  );
}
