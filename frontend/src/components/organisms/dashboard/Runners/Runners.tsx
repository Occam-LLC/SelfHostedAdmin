import { useSearchParams } from "wouter";
import { SegmentedControl } from "@components/atoms/SegmentedControl";
import { Text } from "@components/atoms/Text";
import { RunnerTable } from "@components/organisms/runner";
import { RunnerStatus } from "@generated/api";
import { useI18n } from "@i18n";
import { oneOf } from "@utils/oneOf";
import { DataGate } from "../DataGate";

const ALL = "";

/** Which runners there are and whether they work. The URL holds the chosen state. */
export function Runners() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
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
