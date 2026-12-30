import { useSearchParams } from "wouter";
import { ButtonLink } from "@components/atoms/ButtonLink";
import { Row } from "@components/atoms/Row";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { Text } from "@components/atoms/Text";
import { ImportNotice, OperationList, useManagement } from "@components/organisms/management";
import { RunnerTable } from "@components/organisms/runner";
import { RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { countInstances, STATUS_ORDER } from "@utils/instances";
import { oneOf } from "@utils/oneOf";
import { DataGate } from "../DataGate";

const ALL = "";

/**
 * Which runners there are, and whether they work. The URL holds the chosen state,
 * which a runner is in when any part of its parallelism is.
 */
export function Runners() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const { management, failed } = useManagement();
  const status = oneOf<RunnerStatus | typeof ALL>(
    Object.values(RunnerStatus),
    params.get("status"),
    ALL,
  );
  const options: { value: RunnerStatus | typeof ALL; label: string }[] = [
    { value: ALL, label: t.filter.anyStatus },
    ...STATUS_ORDER.map((value) => ({ value, label: t.runnerStatus[value] })),
  ];
  return (
    <DataGate>
      {({ runners, creating }) => {
        const matched = runners.filter((runner) => !status || countInstances(runner, status) > 0);
        // one that is not there yet is in none of the states
        const added = status ? [] : creating;
        return (
          <>
            <Row wrap>
              <Text size="lg">{t.nav.runners}</Text>
              <ButtonLink href="/runners/new">{t.newRunner.heading}</ButtonLink>
            </Row>
            {management ? (
              <>
                <ImportNotice management={management} />
                <OperationList operations={management.operations} />
              </>
            ) : (
              <Text color="muted">{failed ? t.state.loadFailed : t.state.loading}</Text>
            )}
            <SegmentedControl
              options={options}
              value={status}
              onChange={(next) =>
                setParams(new URLSearchParams(next ? { status: next } : {}), { replace: true })
              }
            />
            {runners.length > 0 && matched.length === 0 ? (
              <Text color="muted">{t.state.noMatchingRunners}</Text>
            ) : (
              <RunnerTable runners={matched} creating={added} />
            )}
          </>
        );
      }}
    </DataGate>
  );
}
