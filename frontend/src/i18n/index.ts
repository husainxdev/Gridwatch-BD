import { bn } from "./bn.ts";
import { en, type I18nDictionary, type I18nKey } from "./en.ts";

export type GridLocale = "bn" | "en";

export function getDictionary(locale: GridLocale): I18nDictionary {
  return locale === "en" ? en : bn;
}

export function t(
  locale: GridLocale,
  key: I18nKey,
  vars?: Record<string, string | number>,
): string {
  const dict = getDictionary(locale);
  let text = dict[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

export { en, bn };
export type { I18nDictionary, I18nKey };
