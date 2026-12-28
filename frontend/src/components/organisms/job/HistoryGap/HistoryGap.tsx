import { Text } from "@components/atoms/Text";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";

interface HistoryGapProps {
  /** The runners whose jobs are being listed. */
  runners: Runner[];
}

/** Says whose finished jobs are missing from a list, so that it does not look complete. */
export function HistoryGap({ runners }: HistoryGapProps) {
  const { t } = useI18n();
  const without = runners.filter((runner) => !runner.hasHistory);
  if (without.length === 0) return null;
  return (
    <Text size="sm" color="muted">
      {t.state.noHistory(without.map((runner) => runner.name).join(", "))}
    </Text>
  );
}
