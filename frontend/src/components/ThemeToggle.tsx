"use client";

import { useEffect, useState } from "react";
import { LuMoon, LuSun } from "../icons";
import { useLanguage } from "../language";

type Theme = "light" | "dark";

export function ThemeToggle() {
  const { locale } = useLanguage();
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const current =
      document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    setTheme(current);
    setMounted(true);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("gridwatch-theme", next);
    } catch {}
    window.dispatchEvent(
      new CustomEvent("gridwatch-theme-change", { detail: next }),
    );
  }

  const label =
    locale === "bn"
      ? theme === "dark"
        ? "হালকা থিম চালু করুন"
        : "ডার্ক থিম চালু করুন"
      : theme === "dark"
        ? "Switch to light theme"
        : "Switch to dark theme";

  return (
    <button
      type="button"
      className="gw-icon-btn gw-theme-toggle"
      aria-label={label}
      title={label}
      disabled={!mounted}
      onClick={toggle}
    >
      {theme === "dark" ? (
        <LuSun aria-hidden="true" />
      ) : (
        <LuMoon aria-hidden="true" />
      )}
    </button>
  );
}
