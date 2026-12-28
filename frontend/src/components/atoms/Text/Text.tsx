import { clsx } from "clsx";
import { ComponentProps } from "react";
import { theme } from "@configs/theme.css";
import styles from "./Text.css";

interface TextProps extends Omit<ComponentProps<"span">, "color"> {
  size?: keyof typeof theme.font;
  color?: keyof typeof styles.color;
}

/** Inline text in one of the theme's sizes and colors. */
export function Text({ size = "md", color = "text", className, ...props }: TextProps) {
  return (
    <span
      className={clsx(styles.root, styles.size[size], styles.color[color], className)}
      {...props}
    />
  );
}
