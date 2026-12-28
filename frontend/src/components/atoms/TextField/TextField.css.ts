import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    display: "flex",
    flexDirection: "column",
    gap: theme.space.xs,
    fontSize: theme.font.sm,
    color: theme.color.muted,
  }),
  input: style({
    boxSizing: "border-box",
    width: "100%",
    maxWidth: "480px",
    background: theme.color.bg,
    color: theme.color.text,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    padding: theme.space.sm,
    font: "inherit",
    fontSize: theme.font.md,
  }),
};

export default styles;
