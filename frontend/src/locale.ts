import bangla from "./locales/bn.json";
import english from "./locales/en.json";

export type Locale = "bn" | "en";
export type Translate = (
  message: string | null | undefined,
  ...values: (string | number | null | undefined)[]
) => string;

export const languagePreference = "gridwatch-language";
export const defaultLocale: Locale = "bn";

export function supportedLocale(value: string | null | undefined): Locale {
  return value === "en" ? "en" : defaultLocale;
}

const messages: Record<Locale, Readonly<Record<string, string>>> = {
  bn: bangla,
  en: english,
};

export function translate(
  locale: Locale,
  message: string | null | undefined,
  ...values: (string | number | null | undefined)[]
) {
  if (!message) return "";
  let template = message;
  {
    const key = message.trim().replace(/\s+/g, " ");
    const translated = Object.hasOwn(messages[locale], key)
      ? messages[locale][key]
      : undefined;
    if (translated !== undefined) {
      template =
        (message.match(/^\s+/)?.[0] ?? "") +
        translated +
        (message.match(/\s+$/)?.[0] ?? "");
    }
    // Convert numerals in the interface copy only. User-entered values are interpolated later.
    if (locale === "en")
      template = template.replace(/[০-৯]/g, (digit) =>
        String(digit.charCodeAt(0) - 0x09e6),
      );
  }
  return values.length
    ? template.replace(/\{(\d+)\}/g, (whole, index) =>
        String(values[Number(index)] ?? whole),
      )
    : template;
}

export function documentLocale(): Locale {
  return typeof document === "undefined"
    ? defaultLocale
    : supportedLocale(document.documentElement.lang);
}
