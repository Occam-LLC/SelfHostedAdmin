import { use } from "react";
import { I18nContext } from "./context";
import { locales } from "./locale";

/** The current language: `t` holds its messages. */
export function useI18n() {
  const { locale, setLocale } = use(I18nContext);
  return { locale, setLocale, t: locales[locale].dictionary };
}
