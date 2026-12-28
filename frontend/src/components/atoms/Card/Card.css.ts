import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    background: theme.color.surface,
    border: `1px solid ${theme.color.line}`,
    borderRadius: theme.radius.md,
    padding: theme.space.md,
  }),
};

export default styles;
