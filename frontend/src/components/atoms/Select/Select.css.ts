import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

// drawn here because `appearance: none` removes the native one; the color is theme.color.muted
const arrow = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23a3a2c8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")`;

const styles = {
  root: style({
    // Safari gives a native select its own height, whatever the padding
    appearance: "none",
    boxSizing: "border-box",
    height: theme.control.height,
    // as wide as its longest option, within reason
    width: "auto",
    alignSelf: "flex-start",
    maxWidth: "min(100%, 360px)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    backgroundColor: theme.color.surface,
    backgroundImage: arrow,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `right ${theme.space.sm} center`,
    color: theme.color.text,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    padding: `0 32px 0 ${theme.space.md}`,
    font: "inherit",
    fontSize: theme.font.sm,
    cursor: "pointer",
  }),
};

export default styles;
