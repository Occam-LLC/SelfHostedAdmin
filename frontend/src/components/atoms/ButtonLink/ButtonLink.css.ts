import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    border: `1px solid ${theme.color.series}`,
    borderRadius: "8px",
    boxSizing: "border-box",
    display: "inline-flex",
    alignItems: "center",
    minHeight: theme.control.height,
    padding: `${theme.space.xs} ${theme.space.md}`,
    background: theme.color.series,
    color: theme.color.text,
    fontSize: theme.font.sm,
    textDecoration: "none",
    whiteSpace: "nowrap",
  }),
};

export default styles;
