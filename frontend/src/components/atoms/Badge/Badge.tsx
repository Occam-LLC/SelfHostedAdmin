import { clsx } from "clsx";
import { ComponentProps } from "react";
import styles from "./Badge.css";

interface BadgeProps extends Omit<ComponentProps<"span">, "color"> {
  color?: keyof typeof styles.color;
}

/** A short state label. */
export function Badge({ color = "muted", className, ...props }: BadgeProps) {
  return <span className={clsx(styles.root, styles.color[color], className)} {...props} />;
}
