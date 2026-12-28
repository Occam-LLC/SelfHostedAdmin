import styles from "./Meter.css";

interface MeterProps {
  /** Filled share from 0 to 1. */
  ratio: number;
  label: string;
}

/** A share of a whole as a bar. */
export function Meter({ ratio, label }: MeterProps) {
  const percent = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      className={styles.root}
      role="meter"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={styles.fill} style={{ width: `${percent}%` }} />
    </div>
  );
}
