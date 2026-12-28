import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/sora/latin-700.css";
import "@configs/theme.css";
import { I18nProvider } from "@i18n";
import { Routes } from "./routes";

// the dev server's modules must not be cached
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
    console.error("service worker registration failed", error);
  });
}

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <Routes />
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);
