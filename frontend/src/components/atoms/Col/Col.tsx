import { clsx } from "clsx";
import { ComponentProps } from "react";
import { theme } from "@configs/theme.css";
import styles from "./Col.css";

interface ColProps extends ComponentProps<"div"> {
  gap?: keyof typeof theme.space;
}

/** Lays its children out in a column. */
export function Col({ gap = "sm", className, ...props }: ColProps) {
  return <div className={clsx(styles.root, styles.gap[gap], className)} {...props} />;
}
