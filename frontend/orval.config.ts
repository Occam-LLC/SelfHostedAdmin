import { defineConfig } from "orval";

export default defineConfig({
  api: {
    input: "../backend/openapi.json",
    output: {
      target: "src/generated/api.ts",
      client: "react-query",
      httpClient: "fetch",
      clean: true,
      override: { mutator: { path: "src/configs/apiFetch.ts", name: "apiFetch" } },
    },
  },
});
