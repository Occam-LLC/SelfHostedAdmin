import { useSearchParams } from "wouter";
import { ButtonLink } from "@components/atoms/ButtonLink";
import { Row } from "@components/atoms/Row";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { Text } from "@components/atoms/Text";
import {
  GroupTable,
  ImportNotice,
  OperationList,
  useManagement,
} from "@components/organisms/management";
import { RunnerTable } from "@components/organisms/runner";
import { RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { isScaling } from "@utils/operations";
import { oneOf } from "@utils/oneOf";
import { DataGate } from "../DataGate";

const ALL = "";

/** Which runners there are, whether they work, and how many jobs they take at once. The URL holds the chosen state. */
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
    ...Object.values(RunnerStatus).map((value) => ({ value, label: t.runnerStatus[value] })),
  ];
  return (
    <DataGate>
      {({ runners }) => {
        const matched = runners.filter((runner) => !status || runner.status === status);
        return (
          <>
            <Row wrap>
              <Text size="lg">{t.nav.runners}</Text>
              <ButtonLink href="/runners/new">{t.newRunner.heading}</ButtonLink>
            </Row>
            {management ? (
              <>
                <ImportNotice management={management} />
                <GroupTable management={management} runners={runners} />
                <OperationList
                  // the others are shown with the group they resize
                  operations={management.operations.filter(
                    (operation) => !management.groups.some((group) => isScaling(operation, group)),
                  )}
                />
              </>
            ) : (
              <Text color="muted">{failed ? t.state.loadFailed : t.state.loading}</Text>
            )}
            <Text size="lg">{t.runner.each}</Text>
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
              <RunnerTable runners={matched} />
            )}
          </>
        );
      }}
    </DataGate>
  );
}
