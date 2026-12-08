"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { placeLabel } from "./bangla";
import {
  defaultLocale,
  languagePreference,
  supportedLocale,
  translate,
  type Locale,
  type Translate,
} from "./locale";

type Language = {
  locale: Locale;
  choose: (locale: Locale) => void;
  t: Translate;
};

const LanguageContext = createContext<Language>({
  locale: defaultLocale,
  choose: () => {},
  t: (message, ...values) => translate(defaultLocale, message, ...values),
});

export function LanguageProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocale] = useState(initialLocale);
  const choose = useCallback((next: Locale) => {
    document.documentElement.lang = next;
    document.title = translate(next, "GridWatch BD — বিদ্যুতের খবর");
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        translate(
          next,
          "আপনার এলাকার ঘোষিত বিদ্যুৎ বন্ধের সময়সূচি ও মূল নোটিশ দেখুন, নিজের সংযোগের খবর জানান এবং কাজের সময় মিলিয়ে নিন।",
        ),
      );
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${languagePreference}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    try {
      localStorage.setItem(languagePreference, next);
    } catch {
      // The cookie and current page still work with local storage disabled.
    }
    setLocale(next);
  }, []);

  useEffect(() => {
    function synchronize(event: StorageEvent) {
      if (event.key === languagePreference)
        choose(supportedLocale(event.newValue));
    }
    try {
      const saved = localStorage.getItem(languagePreference);
      if ((saved === "en" || saved === "bn") && saved !== initialLocale)
        choose(saved);
    } catch {}
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, [choose, initialLocale]);

  const value = useMemo<Language>(
    () => ({
      locale,
      choose,
      t: (message, ...values) => translate(locale, message, ...values),
    }),
    [choose, locale],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useTranslations() {
  return useLanguage().t;
}

export function usePlaceLabel() {
  const { locale } = useLanguage();
  return (name: string | null | undefined, englishName?: string | null) =>
    placeLabel(name, locale, englishName);
}
