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

const messages: Readonly<Record<string, string>> = english;

export function translate(
  locale: Locale,
  message: string | null | undefined,
  ...values: (string | number | null | undefined)[]
) {
  if (!message) return "";
  let template = message;
  if (locale === "en") {
    const key = message.trim().replace(/\s+/g, " ");
    const translated = Object.hasOwn(messages, key) ? messages[key] : undefined;
    if (translated !== undefined) {
      template =
        (message.match(/^\s+/)?.[0] ?? "") +
        translated +
        (message.match(/\s+$/)?.[0] ?? "");
    }
    // Convert numerals in the interface copy only. User-entered values are interpolated later.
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
