import styles from "./Tooltip.css";

interface TooltipProps {
  /** Where along the parent's width the tooltip points, from 0 to 1. */
  at: number;
  /** Distance from the parent's top that the tooltip sits above. */
  top: number;
  text: string;
}

/** A floating label inside a positioned parent. It never crosses the parent's sides. */
export function Tooltip({ at, top, text }: TooltipProps) {
  return (
    <div
      role="tooltip"
      className={styles.root}
      style={{ left: `${at * 100}%`, top, transform: `translate(${-at * 100}%, -100%)` }}
    >
      {text}
    </div>
  );
}
