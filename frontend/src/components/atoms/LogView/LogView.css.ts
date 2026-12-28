import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    maxHeight: "65vh",
    overflow: "auto",
    margin: 0,
    padding: theme.space.md,
    background: theme.color.surface,
    border: `1px solid ${theme.color.line}`,
    borderRadius: theme.radius.md,
    fontSize: theme.font.sm,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  }),
};

export default styles;
