import { Dictionary, en } from "./locales/en";
import { ja } from "./locales/ja";
import { ko } from "./locales/ko";
import { zhCN } from "./locales/zhCN";

export const Locale = { En: "en", Ja: "ja", ZhCn: "zh-CN", Ko: "ko" } as const;
export type Locale = (typeof Locale)[keyof typeof Locale];

export const locales = {
  en: { dictionary: en, name: "English", short: "EN" },
  ja: { dictionary: ja, name: "日本語", short: "JA" },
  "zh-CN": { dictionary: zhCN, name: "简体中文", short: "ZH" },
  ko: { dictionary: ko, name: "한국어", short: "KO" },
} as const satisfies Record<Locale, { dictionary: Dictionary; name: string; short: string }>;

/** Reads a stored locale, falling back to English for anything unknown. */
export const toLocale = (value: string | null): Locale =>
  new Map<string | null, Locale>(Object.values(Locale).map((locale) => [locale, locale])).get(
    value,
  ) ?? Locale.En;
