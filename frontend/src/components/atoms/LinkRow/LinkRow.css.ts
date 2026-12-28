import { style } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({
    cursor: "pointer",
    selectors: { "&:hover": { background: theme.color.selected } },
  }),
};

export default styles;
