import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    position: "absolute",
    zIndex: 1,
    width: "max-content",
    padding: `${theme.space.xs} ${theme.space.sm}`,
    border: `1px solid ${theme.color.line}`,
    borderRadius: "8px",
    background: theme.color.bg,
    fontSize: theme.font.sm,
    whiteSpace: "pre-line",
    pointerEvents: "none",
  }),
};

export default styles;
