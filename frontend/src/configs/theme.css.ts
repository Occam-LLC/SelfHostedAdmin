import { createGlobalTheme, createGlobalThemeContract, globalStyle } from "@vanilla-extract/css";

export const theme = createGlobalThemeContract(
  {
    color: {
      bg: null,
      surface: null,
      text: null,
      muted: null,
      line: null,
      track: null,
      series: null,
      accent: null,
      selected: null,
      warn: null,
      ok: null,
      active: null,
      bad: null,
    },
    space: { xs: null, sm: null, md: null, lg: null },
    radius: { md: null },
    /** The height of what can be pressed or chosen from. */
    control: { height: null },
    font: { sm: null, md: null, lg: null, xl: null },
  },
  (_, path) => path.join("-"),
);

createGlobalTheme(":root", theme, {
  color: {
    bg: "#0f0e24",
    surface: "#18173a",
    text: "#eeeefb",
    muted: "#a3a2c8",
    line: "#2d2b5c",
    track: "#25244f",
    series: "#7b74f2",
    accent: "#05b0ce",
    selected: "#2b2870",
    warn: "#fab219",
    ok: "#12b581",
    active: "#22c3df",
    bad: "#ee7070",
  },
  space: { xs: "4px", sm: "8px", md: "16px", lg: "24px" },
  radius: { md: "12px" },
  control: { height: "36px" },
  font: { sm: "0.8125rem", md: "0.9375rem", lg: "1.125rem", xl: "1.625rem" },
});

// native controls and scrollbars follow
globalStyle(":root", { colorScheme: "dark" });

globalStyle("body", {
  margin: 0,
  background: theme.color.bg,
  color: theme.color.text,
  fontFamily: "system-ui, sans-serif",
  // a fixed ratio, because each script's fallback font has its own "normal" line height
  lineHeight: 1.5,
});

// form controls do not inherit it by themselves
globalStyle("button, input, select", { lineHeight: "inherit" });
