import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    width: "100%",
    background: theme.color.surface,
    color: theme.color.muted,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    padding: theme.space.xs,
    font: "inherit",
    fontSize: theme.font.sm,
    cursor: "pointer",
  }),
};

export default styles;
