import { fileURLToPath } from "node:url";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const source = (path: string) => fileURLToPath(new URL(`./src/${path}`, import.meta.url));

export default defineConfig({
  plugins: [react(), vanillaExtractPlugin()],
  resolve: {
    alias: {
      "@components": source("components"),
      "@configs": source("configs"),
      "@utils": source("utils"),
      "@generated": source("generated"),
      "@i18n": source("i18n"),
    },
  },
  server: { proxy: { "/api": "http://127.0.0.1:43110" } },
});
