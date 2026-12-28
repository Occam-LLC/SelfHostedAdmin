import { useState } from "react";
import { clsx } from "clsx";
import { Tooltip } from "@components/atoms/Tooltip";
import styles from "./StackedBars.css";

interface StackedBarsProps {
  columns: {
    key: number;
    label: string;
    detail: string;
    segments: { color: keyof typeof styles.color; value: number }[];
  }[];
}

const PLOT = 160;
const TALLEST = 150;

const sum = (segments: { value: number }[]) =>
  segments.reduce((total, { value }) => total + value, 0);

/** A column chart of counts. Each column's detail is shown on hover, focus or tap. */
export function StackedBars({ columns }: StackedBarsProps) {
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const max = Math.max(1, ...columns.map((column) => sum(column.segments)));
  const index = columns.findIndex((column) => column.key === activeKey);
  const active = columns[index];
  return (
    <div className={styles.root} onMouseLeave={() => setActiveKey(null)}>
      {columns.map((column) => (
        <button
          type="button"
          key={column.key}
          className={styles.column}
          aria-label={column.detail}
          onMouseEnter={() => setActiveKey(column.key)}
          onFocus={() => setActiveKey(column.key)}
          onClick={() => setActiveKey(column.key)}
          onBlur={() => setActiveKey(null)}
        >
          <div className={styles.stack}>
            {column.segments
              .filter(({ value }) => value > 0)
              .map(({ color, value }) => (
                <div
                  key={color}
                  className={clsx(styles.segment, styles.color[color])}
                  style={{ height: `${(value / max) * TALLEST}px` }}
                />
              ))}
          </div>
          <span className={styles.label}>{column.label || "\u00a0"}</span>
        </button>
      ))}
      {active && (
        <Tooltip
          at={(index + 0.5) / columns.length}
          top={PLOT - (sum(active.segments) / max) * TALLEST - 8}
          text={active.detail}
        />
      )}
    </div>
  );
}
