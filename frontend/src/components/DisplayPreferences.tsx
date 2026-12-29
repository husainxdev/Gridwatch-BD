"use client";

import { useLanguage } from "../language";

import { useEffect, useId, useRef, useState } from "react";
import { newerBuild } from "../area-tools";
import { setNumeralStyle } from "../bangla";
import { OFFLINE_CACHE_EVENT } from "../client";
import { LuCheck, LuChevronDown, LuX } from "../icons";
import { Button } from "./ui";

type Size = "normal" | "large" | "larger";

export function DisplayPreferences() {
  const { locale, choose, t } = useLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const position = () => {
      const rect = trigger.current?.getBoundingClientRect();
      const panel = dialog.current;
      if (!rect || !panel) return;
      const viewportWidth = document.documentElement.clientWidth;
      panel.style.setProperty(
        "--settings-left",
        `${Math.max(12, Math.min(viewportWidth - panel.offsetWidth - 12, rect.right - panel.offsetWidth))}px`,
      );
      panel.style.setProperty("--settings-top", `${rect.bottom + 8}px`);
    };
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open]);

  const [size, setSize] = useState<Size>("normal");
  const [lowData, setLowData] = useState(false);
  const [pauseHeading, setPauseHeading] = useState(false);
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
      const dataPreference = localStorage.getItem("gridwatch-low-data");
      const connection = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
      ).connection;
      setLowData(
        dataPreference === "1" ||
          (dataPreference === null && connection?.saveData === true),
      );
      setPauseHeading(
        window.localStorage.getItem("gridwatch-pause-heading") === "1",
      );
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
    document.documentElement.dataset.pauseHeading = String(pauseHeading);
  }, [ready, size, lowData, latin, pauseHeading]);

  // Persist explicit choices only. A late hydration effect must not
  // overwrite preferences changed in another tab.
  function persist(key: string, value: string | boolean) {
    try {
      localStorage.setItem(
        "gridwatch-" + key,
        typeof value === "boolean" ? (value ? "1" : "0") : value,
      );
    } catch {}
  }
  function chooseSize(next: Size) {
    setSize(next);
    persist("font-size", next);
  }
  function chooseNumerals(nextLatin: boolean) {
    setNumberStyle({ locale, latin: nextLatin });
    try {
      localStorage.setItem(
        `gridwatch-numerals-${locale}`,
        nextLatin ? "latin" : "bangla",
      );
    } catch {}
  }

  return (
    <div className="reading-menu">
      <Button
        ref={trigger}
        type="button"
        className="reading-trigger btn-outline"
        disabled={!ready}
        aria-label={t("পড়ার সুবিধা")}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <span aria-hidden="true">{locale === "bn" ? "অ" : "Aa"}</span>
        <LuChevronDown aria-hidden="true" />
      </Button>
      <dialog
        ref={dialog}
        id={id}
        className="reading-panel"
        aria-labelledby={`${id}-title`}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus();
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const { left, right, top, bottom } =
            event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < left ||
            event.clientX > right ||
            event.clientY < top ||
            event.clientY > bottom
          ) {
            event.currentTarget.close();
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls =
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            );
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <div className="reading-panel-heading">
          <h2 id={`${id}-title`}>{t("পড়ার সুবিধা")}</h2>
          <Button
            type="button"
            aria-label={t("সেটিংস বন্ধ করুন")}
            onClick={() => dialog.current?.close()}
          >
            <LuX aria-hidden="true" />
          </Button>
        </div>
        <div className="reading-settings-row">
          <span id={`${id}-language`}>{t("ভাষা")}</span>
          <div
            role="group"
            aria-labelledby={`${id}-language`}
            className="reading-segments"
          >
            <Button
              type="button"
              lang="bn"
              aria-pressed={locale === "bn"}
              onClick={() => choose("bn")}
            >
              {locale === "bn" && <LuCheck aria-hidden="true" />} বাংলা
            </Button>
            <Button
              type="button"
              lang="en"
              aria-pressed={locale === "en"}
              onClick={() => choose("en")}
            >
              {locale === "en" && <LuCheck aria-hidden="true" />} English
            </Button>
          </div>
        </div>
        <div className="reading-settings-row">
          <div>
            <span id={`${id}-size`}>{t("লেখার আকার")}</span>
            <small aria-live="polite">
              {t(
                { normal: "স্বাভাবিক", large: "বড়", larger: "আরও বড়" }[size],
              )}
            </small>
          </div>
          <div
            role="group"
            aria-labelledby={`${id}-size`}
            className="reading-segments"
          >
            <Button
              type="button"
              aria-label={t("অ− লেখা ছোট করুন")}
              disabled={size === "normal"}
              aria-disabled={size === "normal"}
              onClick={() => chooseSize(size === "larger" ? "large" : "normal")}
            >
              {locale === "en" ? "A−" : "অ−"}
            </Button>
            <Button
              type="button"
              aria-label={t("অ+ লেখা বড় করুন")}
              disabled={size === "larger"}
              aria-disabled={size === "larger"}
              onClick={() => chooseSize(size === "normal" ? "large" : "larger")}
            >
              {locale === "en" ? "A+" : "অ+"}
            </Button>
          </div>
        </div>
        <div className="reading-settings-row">
          <div>
            <span id={`${id}-data`}>{t("লাইট মোড")}</span>
            <small id={`${id}-data-help`}>
              {locale === "en"
                ? "Reduce motion and skip optional home weather and grid feeds"
                : "অ্যানিমেশন কমান এবং হোমপেজে আবহাওয়া ও জাতীয় গ্রিডের তথ্য লোড বন্ধ রাখুন"}
            </small>
          </div>
          <Button
            type="button"
            className="reading-switch"
            role="switch"
            aria-checked={lowData}
            aria-labelledby={`${id}-data`}
            aria-describedby={`${id}-data-help`}
            onClick={() => {
              persist("low-data", !lowData);
              setLowData(!lowData);
            }}
          >
            <span className="reading-switch-track" aria-hidden="true">
              <span>{lowData && <LuCheck />}</span>
            </span>
          </Button>
        </div>
        <div className="reading-settings-row">
          <span id={`${id}-motion`}>{t("হোমপেজের শিরোনাম স্থির রাখুন")}</span>
          <Button
            type="button"
            className="reading-switch"
            role="switch"
            aria-checked={pauseHeading}
            aria-labelledby={`${id}-motion`}
            onClick={() => {
              persist("pause-heading", !pauseHeading);
              setPauseHeading(!pauseHeading);
            }}
          >
            <span className="reading-switch-track" aria-hidden="true">
              <span>{pauseHeading && <LuCheck />}</span>
            </span>
          </Button>
        </div>
        <div className="reading-settings-row">
          <span id={`${id}-numbers`}>{t("সংখ্যা")}</span>
          <div
            role="group"
            aria-labelledby={`${id}-numbers`}
            className="reading-segments"
          >
            <Button
              type="button"
              aria-pressed={!latin}
              onClick={() => chooseNumerals(false)}
            >
              {!latin && <LuCheck aria-hidden="true" />} ১২৩
            </Button>
            <Button
              type="button"
              aria-pressed={latin}
              onClick={() => chooseNumerals(true)}
            >
              {latin && <LuCheck aria-hidden="true" />} 123
            </Button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function OfflineBanner() {
  const { t, locale } = useLanguage();
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => {
    const revision = process.env.GRIDWATCH_BUILD_REVISION ?? "";
    if (!/^[a-f0-9]{40}$/.test(revision)) return;
    const controller = new AbortController();
    let last = 0;
    async function check() {
      if (!navigator.onLine || document.hidden || Date.now() - last < 60000)
        return;
      last = Date.now();
      try {
        const response = await fetch("/release-info", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const release = await response.json();
        if (release.service === "gridwatch-web")
          setUpdateReady(newerBuild(revision, release.revision));
      } catch {
        /* Offline or unavailable release metadata is not evidence of an update. */
      }
    }
    void check();
    const timer = window.setInterval(check, 900000);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const [offline, setOffline] = useState(false);
  const [servedCache, setServedCache] = useState(false);

  useEffect(() => {
    const update = () => {
      const isOff = !navigator.onLine;
      setOffline(isOff);
      if (!isOff) setServedCache(false);
    };
    const onOfflineCache = () => setServedCache(true);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener(OFFLINE_CACHE_EVENT, onOfflineCache);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener(OFFLINE_CACHE_EVENT, onOfflineCache);
    };
  }, []);

  if (updateReady && !offline && !servedCache)
    return (
      <div className="offline-banner" role="status">
        {locale === "en"
          ? "A different version is available. Save your work first."
          : "নতুন সংস্করণ পাওয়া গেছে। আগে কাজ সংরক্ষণ করুন।"}{" "}
        <button type="button" onClick={() => window.location.reload()}>
          {locale === "en" ? "Reload" : "আবার লোড করুন"}
        </button>
      </div>
    );
  return offline || servedCache ? (
    <p className="offline-banner" role="status">
      {t("অফলাইন, সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।")}
    </p>
  ) : null;
}
