import { clsx } from "clsx";
import styles from "./Dot.css";

interface DotProps {
  color: keyof typeof styles.color;
  label: string;
}

/** A state indicator that also names the state. */
export function Dot({ color, label }: DotProps) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={clsx(styles.root, styles.color[color])}
    />
  );
}
