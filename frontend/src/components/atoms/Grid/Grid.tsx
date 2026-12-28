import { clsx } from "clsx";
import { ComponentProps } from "react";
import styles from "./Grid.css";

interface GridProps extends ComponentProps<"div"> {
  min: keyof typeof styles.min;
}

/** Equal columns that wrap when they would get narrower than `min`. */
export function Grid({ min, className, ...props }: GridProps) {
  return <div className={clsx(styles.root, styles.min[min], className)} {...props} />;
}
