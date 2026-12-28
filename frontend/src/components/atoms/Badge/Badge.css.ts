import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    border: "1px solid currentColor",
    borderRadius: theme.radius.md,
    padding: `0 ${theme.space.sm}`,
    fontSize: theme.font.sm,
    whiteSpace: "nowrap",
  }),
  color: styleVariants(
    {
      ok: theme.color.ok,
      active: theme.color.active,
      bad: theme.color.bad,
      warn: theme.color.warn,
      muted: theme.color.muted,
    },
    (color) => ({ color }),
  ),
};

export default styles;
