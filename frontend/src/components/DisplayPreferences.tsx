"use client";

import { useLanguage } from "../language";

import { useEffect, useState } from "react";
import { setNumeralStyle } from "../bangla";
import { Button } from "./ui";

type Size = "normal" | "large" | "larger";

export function DisplayPreferences() {
  const { locale, choose, t } = useLanguage();
  const [size, setSize] = useState<Size>("normal");
  const [lowData, setLowData] = useState(false);
  const [ready, setReady] = useState(false);
  const [numberStyle, setNumberStyle] = useState<{
    locale: typeof locale;
    latin: boolean;
  }>();
  const latin =
    numberStyle?.locale === locale ? numberStyle.latin : locale === "en";
  useEffect(() => {
    try {
      const preference = window.localStorage.getItem("gridwatch-font-size");
      if (preference === "large" || preference === "larger")
        setSize(preference);
      setLowData(window.localStorage.getItem("gridwatch-low-data") === "1");
    } catch {}
    setReady(true);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/gridwatch-sw.js").catch(() => {});
    }
  }, []);
  useEffect(() => {
    try {
      const saved =
        localStorage.getItem(`gridwatch-numerals-${locale}`) ??
        (locale === "bn" ? localStorage.getItem("gridwatch-numerals") : null);
      if (saved === "latin" || saved === "bangla") {
        setNumberStyle({ locale, latin: saved === "latin" });
      }
    } catch {}
  }, [locale]);

  useEffect(() => {
    if (!ready) return;
    setNumeralStyle(latin ? "latin" : "bangla");
    document.documentElement.dataset.fontSize = size;
    document.documentElement.dataset.lowData = String(lowData);
    try {
      window.localStorage.setItem("gridwatch-font-size", size);
      window.localStorage.setItem("gridwatch-low-data", lowData ? "1" : "0");
    } catch {}
  }, [ready, size, lowData, latin]);
  return (
    <>
      <div
        className="inline-actions display-preferences"
        aria-label={t("পড়ার সুবিধা")}
      >
        <div
          className="language-switch"
          role="group"
          aria-label={t("ওয়েবসাইটের ভাষা")}
        >
          <Button
            type="button"
            lang="bn"
            className="btn-outline"
            aria-pressed={locale === "bn"}
            onClick={() => choose("bn")}
          >
            বাংলা
          </Button>
          <Button
            type="button"
            lang="en"
            className="btn-outline"
            aria-pressed={locale === "en"}
            onClick={() => choose("en")}
          >
            English
          </Button>
        </div>
        <Button
          type="button"
          className="btn-outline"
          aria-label={t("অ− লেখা ছোট করুন")}
          disabled={size === "normal"}
          onClick={() => setSize(size === "larger" ? "large" : "normal")}
        >
          {locale === "en" ? "A−" : "অ−"}
        </Button>
        <Button
          type="button"
          className="btn-outline"
          aria-label={t("অ+ লেখা বড় করুন")}
          disabled={size === "larger"}
          onClick={() => setSize(size === "normal" ? "large" : "larger")}
        >
          {locale === "en" ? "A+" : "অ+"}
        </Button>
        <Button
          type="button"
          className="btn-outline"
          aria-pressed={lowData}
          onClick={() => setLowData(!lowData)}
        >
          {t("কম ডেটা")}
        </Button>
        <Button
          type="button"
          className="btn-outline"
          aria-pressed={latin}
          aria-label={
            locale === "en"
              ? `১২৩ / 123 ${t("সংখ্যার অঙ্ক বদলান")}`
              : t("১২৩ / 123 সংখ্যার অঙ্ক বদলান")
          }
          onClick={() => {
            setNumberStyle({ locale, latin: !latin });
            try {
              localStorage.setItem(
                `gridwatch-numerals-${locale}`,
                latin ? "bangla" : "latin",
              );
            } catch {}
          }}
        >
          ১২৩ / 123
        </Button>
      </div>
    </>
  );
}

export function OfflineBanner() {
  const { t } = useLanguage();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return offline ? (
    <p className="offline-banner" role="status">
      {t("অফলাইন, সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।")}
    </p>
  ) : null;
}
