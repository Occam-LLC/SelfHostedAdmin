import { createContext } from "react";
import { Locale } from "./locale";

export const I18nContext = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: Locale.En,
  setLocale: () => {},
});
