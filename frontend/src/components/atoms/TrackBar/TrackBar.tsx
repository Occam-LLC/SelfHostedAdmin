import { MouseEvent, useState } from "react";
import { clsx } from "clsx";
import { Tooltip } from "@components/atoms/Tooltip";
import styles from "./TrackBar.css";

interface TrackBarProps {
  /** `start` and `end` are positions from 0 to 1 along the bar. */
  spans: {
    key: string;
    start: number;
    end: number;
    color: keyof typeof styles.color;
    detail: string;
  }[];
}

// spans can be 2px wide, too thin to point at exactly
const REACH_PX = 6;

/** Occupied stretches of a time range. The nearest one's detail is shown on hover or tap. */
export function TrackBar({ spans }: TrackBarProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const active = spans.find((span) => span.key === activeKey);

  const point = (event: MouseEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - left) / width;
    const distance = ({ start, end }: { start: number; end: number }) =>
      Math.max(start - at, at - end, 0);
    const nearest = spans.toSorted((a, b) => distance(a) - distance(b))[0];
    setActiveKey(nearest && distance(nearest) * width <= REACH_PX ? nearest.key : null);
  };

  return (
    <div
      className={styles.root}
      onMouseMove={point}
      onClick={point}
      onMouseLeave={() => setActiveKey(null)}
    >
      <div className={styles.track}>
        {spans.map(({ key, start, end, color }) => (
          <div
            key={key}
            className={clsx(styles.span, styles.color[color])}
            style={{ left: `${start * 100}%`, width: `${(end - start) * 100}%` }}
          />
        ))}
      </div>
      {active && <Tooltip at={(active.start + active.end) / 2} top={-4} text={active.detail} />}
    </div>
  );
}
