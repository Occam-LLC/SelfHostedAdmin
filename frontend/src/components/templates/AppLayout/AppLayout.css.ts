import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", minHeight: "100dvh" }),
  main: style({
    gridColumn: 2,
    width: "100%",
    maxWidth: "1280px",
    marginInline: "auto",
    boxSizing: "border-box",
    padding: theme.space.lg,
  }),
};

export default styles;
