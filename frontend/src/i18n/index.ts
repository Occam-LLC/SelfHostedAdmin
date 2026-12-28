export { I18nProvider } from "./I18nProvider";
export { Locale, locales, toLocale } from "./locale";
import { Dictionary as SourceDictionary } from "./locales/en";
export type Dictionary = SourceDictionary;
export { useI18n } from "./useI18n";
