import { style, styleVariants } from "@vanilla-extract/css";
import { theme } from "@configs/theme.css";

const styles = {
  root: style({ display: "flex", flexDirection: "row", alignItems: "center" }),
  wrap: style({ flexWrap: "wrap" }),
  justify: styleVariants(
    { between: "space-between", start: "flex-start", center: "center" },
    (justifyContent) => ({
      justifyContent,
    }),
  ),
  gap: styleVariants(theme.space, (gap) => ({ gap })),
};

export default styles;
