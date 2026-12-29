import { style } from "@vanilla-extract/css";
import { arrow } from "@configs/arrow";
import { theme } from "@configs/theme.css";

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
    // `appearance: none` removes the native one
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
