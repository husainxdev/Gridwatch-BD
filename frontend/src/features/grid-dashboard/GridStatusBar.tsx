"use client";

import { useState } from "react";
import { t, type GridLocale } from "../../i18n/index.ts";

export type GridTheme = "light" | "dark" | "high-contrast";

export interface GridStatusBarProps {
  locale: GridLocale;
  theme: GridTheme;
  status: "ok" | "stale" | "unavailable";
  staleMinutes: number | null;
  isOffline: boolean;
  onToggleLocale: () => void;
  onChangeTheme: (theme: GridTheme) => void;
  onOpenMethodology: () => void;
}

export function GridStatusBar({
  locale,
  theme,
  status,
  staleMinutes,
  isOffline,
  onToggleLocale,
  onChangeTheme,
  onOpenMethodology,
}: GridStatusBarProps) {
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const badgeLabel = isOffline
    ? t(locale, "statusOffline")
    : status === "ok"
      ? t(locale, "statusLive")
      : status === "stale"
        ? t(locale, "statusStale")
        : t(locale, "statusUnavailable");

  const updatedText =
    staleMinutes !== null && staleMinutes > 0
      ? t(locale, "updatedAgo", { minutes: staleMinutes })
      : t(locale, "updatedJustNow");

  return (
    <header
      className="sticky top-0 z-20 border-b px-4 py-3 backdrop-blur-md"
      style={{
        backgroundColor: "var(--topbar)",
        borderColor: "var(--topbar-border)",
      }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide"
            style={{
              backgroundColor:
                isOffline || status !== "ok"
                  ? "var(--amber-surface)"
                  : "var(--on-bg)",
              color:
                isOffline || status !== "ok"
                  ? "var(--chart-amber)"
                  : "var(--on-color)",
            }}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor:
                  isOffline || status !== "ok"
                    ? "var(--chart-amber)"
                    : "var(--on-color)",
              }}
            />
            {badgeLabel}
          </span>
          <span
            className="gw-tabular text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            {updatedText}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleLocale}
            className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-solid)",
              color: "var(--text)",
            }}
            aria-label={locale === "bn" ? "Switch to English" : "বাংলায় দেখুন"}
          >
            {t(locale, "langToggleLabel")}
          </button>

          <label className="sr-only" htmlFor="gw-theme-select">
            Theme
          </label>
          <select
            id="gw-theme-select"
            value={theme}
            onChange={(e) => onChangeTheme(e.target.value as GridTheme)}
            className="gw-touch-target rounded-lg border px-2.5 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-solid)",
              color: "var(--text)",
            }}
          >
            <option value="light">{t(locale, "themeLight")}</option>
            <option value="dark">{t(locale, "themeDark")}</option>
            <option value="high-contrast">
              {t(locale, "themeHighContrast")}
            </option>
          </select>

          <button
            type="button"
            onClick={handleShare}
            className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface-solid)",
              color: "var(--text)",
            }}
          >
            {copied ? t(locale, "shareCopied") : t(locale, "shareView")}
          </button>

          <button
            type="button"
            onClick={onOpenMethodology}
            className="gw-touch-target rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--pill-active-bg)",
              color: "var(--pill-active-text)",
            }}
          >
            {t(locale, "methodologyButton")}
          </button>
        </div>
      </div>
    </header>
  );
}
