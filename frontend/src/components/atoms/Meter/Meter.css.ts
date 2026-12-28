import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    height: "6px",
    borderRadius: "3px",
    background: theme.color.track,
    overflow: "hidden",
  }),
  fill: style({
    height: "100%",
    borderRadius: "3px",
    background: `linear-gradient(90deg, ${theme.color.series}, ${theme.color.accent})`,
  }),
};

export default styles;
