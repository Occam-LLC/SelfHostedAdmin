import { ReactNode, useState } from "react";
import { I18nContext } from "./context";
import { Locale, toLocale } from "./locale";

const STORAGE_KEY = "locale";

/** Holds the chosen language and remembers it in this browser. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(() => {
    const stored = toLocale(localStorage.getItem(STORAGE_KEY));
    document.documentElement.lang = stored;
    return stored;
  });
  const change = (next: Locale) => {
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
    setLocale(next);
  };
  return <I18nContext value={{ locale, setLocale: change }}>{children}</I18nContext>;
}
