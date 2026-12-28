import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "flex", flexDirection: "row", alignItems: "center" }),
  justify: styleVariants({ between: "space-between", start: "flex-start" }, (justifyContent) => ({
    justifyContent,
  })),
  gap: styleVariants(theme.space, (gap) => ({ gap })),
};

export default styles;
