import { Text } from "@components/atoms/Text";
import { Runner } from "@generated/api";
import { useI18n } from "@i18n";
import { instanceLabel } from "@utils/instances";

interface HistoryGapProps {
  /** The runners whose jobs are being listed. */
  runners: Runner[];
}

/** Says whose finished jobs are missing from a list, so that it does not look complete. */
export function HistoryGap({ runners }: HistoryGapProps) {
  const { t } = useI18n();
  const without = runners.flatMap(({ name, instances }) =>
    instances.filter((item) => !item.hasHistory).map((item) => `${name} / ${instanceLabel(item)}`),
  );
  if (without.length === 0) return null;
  return (
    <Text size="sm" color="muted">
      {t.state.noHistory(without.join(", "))}
    </Text>
  );
}
