import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  button: style({
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    boxSizing: "border-box",
    height: theme.control.height,
    padding: `0 ${theme.space.md}`,
    background: theme.color.surface,
    color: theme.color.text,
    font: "inherit",
    fontSize: theme.font.sm,
    cursor: "pointer",
    selectors: { "&:disabled": { color: theme.color.muted, opacity: 0.5, cursor: "default" } },
  }),
};

export default styles;
