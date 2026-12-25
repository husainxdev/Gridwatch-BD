"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "./language";
import { Link, NavLink, useCurrentPath } from "./navigation";
import { useSession } from "./session";
import { OfflineBanner } from "./components/DisplayPreferences";
import { ThemeToggle } from "./components/ThemeToggle";
import {
  LuActivity,
  LuBookOpen,
  LuMapPin,
  LuMenu,
  LuShield,
  LuSun,
  LuX,
  LuZap,
} from "./icons";

export { Overview } from "./Overview";
export { Sources, Help as Roadmap } from "./SitePages";

export default function App({ children }: { children: ReactNode }) {
  const { locale, choose, t } = useLanguage();
  const { user, signOut } = useSession();
  const currentPath = useCurrentPath();
  const drawer = useRef<HTMLDialogElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [liteMode, setLiteMode] = useState(false);

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem("gridwatch-lite") === "1" ||
        localStorage.getItem("gridwatch-low-data") === "1";
      setLiteMode(saved);
      if (saved) document.documentElement.dataset.lite = "true";
    } catch {}
  }, []);

  function toggleLiteMode() {
    const next = !liteMode;
    setLiteMode(next);
    if (next) {
      document.documentElement.dataset.lite = "true";
    } else {
      delete document.documentElement.dataset.lite;
    }
    try {
      localStorage.setItem("gridwatch-lite", next ? "1" : "0");
    } catch {}
  }

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      toast.success(t("লগআউট হয়েছে"));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSigningOut(false);
    }
  }

  const navItems = [
    { to: "/", label: "পরিস্থিতি", end: true, icon: LuActivity },
    { to: "/areas", label: "এলাকা", end: false, icon: LuMapPin },
    { to: "/notices", label: "বিজ্ঞপ্তি", end: false, icon: LuBookOpen },
    { to: "/weather", label: "আবহাওয়া", end: false, icon: LuSun },
  ];

  return (
    <>
      <div className="gw-backdrop" aria-hidden="true" />
      <div className="gw-perspective-grid" aria-hidden="true" />

      <a className="skip-link" href="#main">
        মূল তথ্যে যান
      </a>

      <div className="gw-app">
        <header className="gw-header gw-glass-strong">
          <div className="gw-container gw-header-inner">
            <Link to="/" className="gw-brand" aria-label="GridWatch BD — হোম">
              <span className="gw-brand-mark" aria-hidden="true">
                <LuZap size={18} />
              </span>
              <span className="gw-brand-text">GridWatch BD</span>
              <span className="gw-city-tag">সিলেট</span>
            </Link>

            <nav className="gw-nav" aria-label="প্রধান নেভিগেশন">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className="gw-nav-link"
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="gw-header-actions">
              <button
                type="button"
                className="gw-icon-btn"
                aria-label="ভাষা পরিবর্তন"
                onClick={() => choose(locale === "bn" ? "en" : "bn")}
              >
                {locale === "bn" ? "EN" : "বাং"}
              </button>

              <ThemeToggle />

              <button
                type="button"
                className="gw-icon-btn gw-desktop-only"
                aria-pressed={liteMode}
                title="কম ডেটা ও দ্রুত গতির জন্য গ্লাস ইফেক্ট বন্ধ করুন"
                onClick={toggleLiteMode}
              >
                লাইট মোড
              </button>

              {user ? (
                <button
                  type="button"
                  className="gw-icon-btn gw-desktop-only"
                  disabled={signingOut}
                  onClick={() => void logout()}
                >
                  {signingOut ? "লগআউট হচ্ছে…" : "লগআউট"}
                </button>
              ) : (
                <Link to="/login" className="gw-icon-btn gw-desktop-only">
                  লগইন
                </Link>
              )}

              <button
                ref={menuBtn}
                type="button"
                className="gw-icon-btn gw-mobile-only"
                aria-label="মেনু খুলুন"
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                aria-controls="gw-mobile-drawer"
                onClick={() => {
                  drawer.current?.showModal();
                  setDrawerOpen(true);
                }}
              >
                <LuMenu size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <dialog
          ref={drawer}
          id="gw-mobile-drawer"
          className="gw-drawer"
          aria-labelledby="gw-drawer-title"
          onClose={() => {
            setDrawerOpen(false);
            menuBtn.current?.focus();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.close();
          }}
        >
          <div className="gw-drawer-inner">
            <div className="gw-drawer-head">
              <strong id="gw-drawer-title">মেনু</strong>
              <button
                type="button"
                className="gw-icon-btn"
                aria-label="মেনু বন্ধ করুন"
                onClick={() => drawer.current?.close()}
              >
                <LuX size={20} aria-hidden="true" />
              </button>
            </div>

            <nav
              className="gw-drawer-nav"
              aria-label="মোবাইল নেভিগেশন"
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) {
                  drawer.current?.close();
                }
              }}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              {user?.role === "admin" && (
                <NavLink to="/admin">
                  <LuShield size={18} aria-hidden="true" />
                  <span>অ্যাডমিন</span>
                </NavLink>
              )}
              {!user && (
                <Link to="/login">
                  <LuShield size={18} aria-hidden="true" />
                  <span>লগইন</span>
                </Link>
              )}
            </nav>

            <button
              type="button"
              className="gw-btn-outline"
              aria-pressed={liteMode}
              onClick={toggleLiteMode}
            >
              {liteMode ? "লাইট মোড চালু আছে" : "লাইট মোড চালু করুন"}
            </button>

            {user && (
              <button
                type="button"
                className="gw-btn-primary"
                disabled={signingOut}
                onClick={() => {
                  drawer.current?.close();
                  void logout();
                }}
              >
                {signingOut ? "লগআউট হচ্ছে…" : "লগআউট"}
              </button>
            )}
          </div>
        </dialog>

        <OfflineBanner />

        <main
          id="main"
          className="gw-main"
          data-page={currentPath.split("?")[0]}
          tabIndex={-1}
        >
          <div className="gw-container">{children}</div>
        </main>

        <footer className="gw-footer" id="emergency-contact">
          <div className="gw-container gw-footer-inner">
            <div className="gw-footer-emergency">
              <a href="tel:999">জরুরি ৯৯৯</a>
              <span>·</span>
              <span>অভিযোগ [REAL COMPLAINT NUMBER]</span>
            </div>
            <div className="gw-footer-sources">
              <span>
                আবহাওয়া: Open-Meteo, সতর্কতা: BMD, নোটিশ: বিদ্যুৎ অফিস
              </span>
              <span>·</span>
              <span>মানুষের রিপোর্ট সরকারি তথ্য নয়।</span>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
