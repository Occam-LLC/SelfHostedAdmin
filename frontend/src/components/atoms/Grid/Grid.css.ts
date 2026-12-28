import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "grid", gap: theme.space.md }),
  min: styleVariants({ tile: "160px", card: "340px" }, (width) => ({
    gridTemplateColumns: `repeat(auto-fit, minmax(min(${width}, 100%), 1fr))`,
  })),
};

export default styles;
