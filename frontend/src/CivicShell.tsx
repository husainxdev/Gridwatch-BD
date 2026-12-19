import { PageMotion } from "./components/PageMotion";
import { useSelectedArea } from "./selected-area";
import { useLanguage, usePlaceLabel } from "./language";
import {
  DisplayPreferences,
  OfflineBanner,
} from "./components/DisplayPreferences";
import { Button, ButtonLink, SectionHeading } from "./components/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useCurrentPath } from "./navigation";
import {
  LuActivity,
  LuBookOpen,
  LuCalendar,
  LuClock,
  LuChevronDown,
  LuPhone,
  LuLayoutGrid,
  LuCircleHelp,
  LuMenu,
  LuMapPin,
  LuShield,
  LuX,
  LuZap,
} from "./icons";
import toast from "react-hot-toast";
import { useSession } from "./session";
import { NotificationBell } from "./Notifications";

import { LuMoon, LuSun, LuRefreshCw } from "react-icons/lu";
import { useLabels, read, store } from "./verdict/Controls";
import NightConstellation from "./verdict/NightConstellation";
import { createContext, useContext } from "react";
const Night = createContext(false);
export const useNight = () => useContext(Night);

function AreaRibbon() {
  const { area, open, loading } = useSelectedArea();
  const place = usePlaceLabel();
  const { t } = useLanguage();
  const label = area ? place(area.name_bn, area.name_en) : t("এলাকা বাছুন");
  return (
    <div className="area-ribbon">
      <Button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        data-empty={!area || undefined}
        disabled={loading}
        className="header-area"
        onClick={(e) => open(e.currentTarget)}
      >
        <LuMapPin aria-hidden="true" />
        <span>{area ? label : t("এলাকা বাছুন")}</span>
        <LuChevronDown aria-hidden="true" />
      </Button>
    </div>
  );
}

export function CivicShell({
  children,
  status,
  onRefresh,
  refreshing,
}: {
  children: ReactNode;
  status: ReactNode;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const lang = useLanguage();
  const { locale, t } = lang;
  const { en, l } = useLabels();
  const { area } = useSelectedArea();
  const services = "/services" + (area ? "?location_id=" + area.id : "");
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(read("gw_v2_theme") === "dark"), []);
  const { user, checking, signOut } = useSession();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const desktopToggle = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 1060px)");
    const close = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const currentPath = useCurrentPath();
  const menuOpen = openFor === currentPath;
  const [signingOut, setSigningOut] = useState(false);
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
  const primaryLinks = (
    <>
      <NavLink to="/" end>
        <LuLayoutGrid aria-hidden="true" />
        {t(" এলাকার তথ্য")}
      </NavLink>
      <NavLink to="/notices">
        <LuBookOpen aria-hidden="true" />
        {t(" নোটিশ")}
      </NavLink>
      <NavLink to="/activities">
        <LuCalendar aria-hidden="true" />
        {t(" কাজের সময়")}
      </NavLink>
      <NavLink to="/dashboard">
        <LuActivity aria-hidden="true" />
        {t(" ড্যাশবোর্ড")}
      </NavLink>
    </>
  );
  const moreLinks = (
    <>
      <NavLink to="/weather">{l("সিলেটের আবহাওয়া", "Sylhet weather")}</NavLink>
      {user && (
        <NavLink to="/notifications">
          {l("আমার বার্তা", "Notifications")}
        </NavLink>
      )}
      {user && (
        <NavLink to="/history">
          <LuClock aria-hidden="true" />
          {t(" আমার ইতিহাস")}
        </NavLink>
      )}
      <NavLink to="/sources">
        <LuShield aria-hidden="true" />
        {t(" উৎস ও তথ্যনীতি")}
      </NavLink>
      <NavLink to="/help">
        <LuCircleHelp aria-hidden="true" />
        {t(" ব্যবহার নির্দেশনা")}
      </NavLink>
      <NavLink to="/tools">
        <LuZap aria-hidden="true" />
        {t(" বিদ্যুৎ ও পরিকল্পনার সরঞ্জাম")}
      </NavLink>
      {user?.role === "admin" && (
        <NavLink to="/admin">
          <LuShield aria-hidden="true" />
          {t(" অ্যাডমিন")}
        </NavLink>
      )}
    </>
  );
  const home = currentPath.split("?")[0] === "/";
  return (
    <Night.Provider value={dark}>
      <div id="gw" data-theme={dark ? "dark" : "light"} lang={locale}>
        <NightConstellation dark={dark} />
        <div className="app-shell">
          <PageMotion />
          <a className="skip-link" href="#main">
            {t("মূল তথ্যে যান")}
          </a>
          <header className="site-header topbar">
            <div className="topbar-inner">
              <Link
                className="brand"
                to="/"
                aria-label={t("GridWatch BD — হোম")}
              >
                <span className="brand-icon">
                  <LuZap size={18} />
                </span>
                <span className="brand-name">GridWatch BD</span>
                <span className="city-pill">{l("সিলেট", "Sylhet")}</span>
              </Link>
              <nav className="civic-main-nav" aria-label={t("প্রধান নেভিগেশন")}>
                {primaryLinks}
                <div
                  className="civic-more"
                  onBlur={(event) => {
                    if (
                      !event.currentTarget.contains(event.relatedTarget) &&
                      !event.currentTarget.querySelector("dialog[open]")
                    )
                      setOpenFor(null);
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Escape" &&
                      menuOpen &&
                      !event.currentTarget.querySelector("dialog[open]")
                    ) {
                      setOpenFor(null);
                      desktopToggle.current?.focus();
                    }
                  }}
                >
                  <Button
                    ref={desktopToggle}
                    className="btn-ghost"
                    type="button"
                    aria-expanded={menuOpen}
                    aria-controls="secondary-navigation"
                    onClick={() => setOpenFor(menuOpen ? null : currentPath)}
                  >
                    {t("আরও ")}
                    <LuChevronDown aria-hidden="true" />
                  </Button>
                  <div
                    id="secondary-navigation"
                    className="civic-dropdown"
                    hidden={!menuOpen}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a"))
                        setOpenFor(null);
                    }}
                  >
                    <Link to={services}>{l("সব সেবা", "All services")}</Link>
                    <NavLink to="/areas">{t(" এলাকা খুঁজুন")}</NavLink>
                    {moreLinks}
                    <div
                      className="account-actions"
                      data-checking={checking || undefined}
                    >
                      {user ? (
                        <>
                          <span
                            className="account-name"
                            title={user.display_name}
                          >
                            {user.display_name.trim().split(/\s+/)[0]}
                          </span>

                          <Button
                            className="btn-sm btn-outline"
                            disabled={signingOut}
                            onClick={() => void logout()}
                          >
                            {signingOut ? t("লগআউট হচ্ছে…") : t("লগআউট")}
                          </Button>
                        </>
                      ) : (
                        <>
                          <Link className="account-login" to="/login">
                            {locale === "bn" ? "প্রবেশ" : t("প্রবেশ")}
                          </Link>
                          <ButtonLink
                            className="btn-sm btn-primary"
                            to="/register"
                          >
                            {t("অ্যাকাউন্ট খুলুন")}
                          </ButtonLink>
                        </>
                      )}
                    </div>

                    <div className="extra-controls">
                      <AreaRibbon />
                      <DisplayPreferences />
                      <a href="#emergency-contact">
                        <LuPhone aria-hidden="true" />
                        {t("জরুরি কল")}
                      </a>
                    </div>
                  </div>
                </div>
              </nav>

              {checking && (
                <span className="sr-only" role="status">
                  {t("সেশন যাচাই হচ্ছে…")}
                </span>
              )}
              <div className="top-actions">
                <span className="live-pill">{status}</span>
                <button
                  className={"btn-refresh" + (refreshing ? " spinning" : "")}
                  aria-label={l("রিফ্রেশ", "Refresh")}
                  disabled={refreshing}
                  onClick={onRefresh}
                >
                  <LuRefreshCw size={14} />
                  <span>{l("রিফ্রেশ", "Refresh")}</span>
                </button>
                <button
                  className="icon-btn"
                  id="lang-toggle"
                  onClick={() => lang.choose(en ? "bn" : "en")}
                >
                  {en ? "বাং" : "EN"}
                </button>
                <button
                  className="icon-btn"
                  id="theme-toggle"
                  aria-label={l("রাতের মোড", "Night mode")}
                  aria-pressed={dark}
                  onClick={() => {
                    document.documentElement.dataset.theme = dark
                      ? "light"
                      : "dark";
                    setDark(!dark);
                    store("gw_v2_theme", dark ? "light" : "dark");
                  }}
                >
                  {dark ? <LuSun size={16} /> : <LuMoon size={16} />}
                </button>

                {user && <NotificationBell userId={user.id} />}
                <Button
                  className="btn-ghost civic-mobile-toggle"
                  type="button"
                  ref={menuToggle}
                  aria-label={t("মেনু খুলুন")}
                  aria-haspopup="dialog"
                  aria-expanded={drawerOpen}
                  aria-controls="site-drawer"
                  onClick={() => {
                    drawer.current?.showModal();
                    setDrawerOpen(true);
                  }}
                >
                  <LuMenu aria-hidden="true" />
                </Button>
              </div>
            </div>
            <dialog
              ref={drawer}
              id="site-drawer"
              className="civic-drawer"
              aria-labelledby="drawer-title"
              onClose={() => {
                setDrawerOpen(false);
                menuToggle.current?.focus();
              }}
              onClick={(event) => {
                if (event.target === event.currentTarget)
                  event.currentTarget.close();
              }}
            >
              <div className="civic-drawer-content">
                <div className="civic-drawer-heading">
                  <SectionHeading id="drawer-title">{t("মেনু")}</SectionHeading>
                  <Button
                    className="btn-ghost"
                    type="button"
                    aria-label={t("মেনু বন্ধ করুন")}
                    aria-expanded="true"
                    aria-controls="site-drawer"
                    onClick={() => drawer.current?.close()}
                  >
                    <LuX aria-hidden="true" />
                  </Button>
                </div>
                <nav
                  aria-label={t("প্রধান নেভিগেশন")}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest("a"))
                      drawer.current?.close();
                  }}
                >
                  {primaryLinks}
                  <NavLink to="/areas">
                    <LuMapPin aria-hidden="true" />
                    {t(" এলাকা খুঁজুন")}
                  </NavLink>
                  <Link to={services}>{l("সব সেবা", "All services")}</Link>
                  <details className="civic-drawer-more">
                    <summary>{l("আরও", "More")}</summary>
                    {moreLinks}
                  </details>
                </nav>
                <AreaRibbon />
                <DisplayPreferences />
                <div className="mobile-account-menu">
                  {user ? (
                    <>
                      <p className="mobile-account-name">{user.display_name}</p>
                      <Button
                        className="btn-outline"
                        disabled={signingOut}
                        onClick={() => {
                          drawer.current?.close();
                          void logout();
                        }}
                      >
                        {signingOut ? t("লগআউট হচ্ছে…") : t("লগআউট")}
                      </Button>
                    </>
                  ) : (
                    <>
                      <ButtonLink
                        className="btn-primary"
                        to="/register"
                        onClick={() => drawer.current?.close()}
                      >
                        {t("অ্যাকাউন্ট খুলুন")}
                      </ButtonLink>
                      <ButtonLink
                        className="btn-outline"
                        to="/login"
                        onClick={() => drawer.current?.close()}
                      >
                        {t("প্রবেশ")}
                      </ButtonLink>
                    </>
                  )}
                </div>
              </div>
            </dialog>
          </header>
          <OfflineBanner />
          {process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true" && (
            <p className="demo-banner" role="note">
              {t(
                "বিচ্ছিন্ন অনুশীলন পরিবেশ — সব ডেমো এলাকা, সময়সূচি ও ঘটনা কাল্পনিক; বাস্তব বিদ্যুৎ তথ্য নয়। ব্যক্তিগত তথ্য দেবেন না।",
              )}
            </p>
          )}
          <main
            id="main"
            className={home ? "container" : "services"}
            data-page={currentPath.split("?")[0]}
            tabIndex={-1}
          >
            {children}
          </main>
          <footer className="site-footer" id="emergency-contact">
            <span>
              {l(
                "তথ্য সূত্র: বিদ্যুৎ অফিসের নোটিশ, Open-Meteo ও বাসিন্দাদের রিপোর্ট",
                "Sources: utility notices, Open-Meteo & resident reports",
              )}{" "}
              · <a href={services}>{l("সব সেবা", "All services")}</a>
            </span>
            <div className="emergency-nums">
              <a href="tel:999">
                {l("জরুরি ", "Emergency ")}
                <strong>{l("৯৯৯", "999")}</strong>
              </a>{" "}
              ·{" "}
              <a href="tel:16200">
                {l("অভিযোগ নম্বর: ", "Complaints: ")}
                <strong>{l("১৬২০০", "16200")}</strong>{" "}
                {l("(বিপিডিবি)", "(BPDB)")}
              </a>
            </div>

            <details>
              <summary>{t("আরও দেখুন")}</summary>
              <p>{t("ছেঁড়া তার বা আগুন থেকে দূরে থাকুন।")}</p>
              <p>
                {t(
                  "বিলে লেখা সংস্থার নাম দেখে কল করুন। গ্রাহক নম্বর ও ঠিকানা কাছে রাখুন।",
                )}
              </p>
              <a href="tel:16899">
                {t("পল্লী বিদ্যুৎ")} {l("১৬৮৯৯", "16899")}
              </a>{" "}
              ·{" "}
              <a href="tel:16999">
                {t("বিদ্যুৎ বিভাগ")} {l("১৬৯৯৯", "16999")}
              </a>
              <div className="emergency-official">
                <h3 id="emergency-official-title">{t("অফিসিয়াল পেজ")}</h3>
                <ul aria-labelledby="emergency-official-title">
                  <li>
                    <a href="https://powerdivision.gov.bd/pages/static-pages/694032a435ce18e1c055fd65">
                      {t("বিদ্যুৎ বিভাগের হটলাইন")}
                    </a>
                  </li>
                  <li>
                    <a href="https://pbs1.sylhet.gov.bd/pages/static-pages/696cb421c4774958d7ba377d">
                      {t("সিলেট পল্লী বিদ্যুৎ ১ · গ্রাহকসেবা কেন্দ্র")}
                    </a>
                  </li>
                  <li>
                    <a href="https://pbs2.sylhet.gov.bd/pages/static-pages/696ca21bc4774958d7b932b9">
                      {t("সিলেট পল্লী বিদ্যুৎ ২ · স্থানীয় অভিযোগ কেন্দ্র")}
                    </a>
                  </li>
                </ul>
              </div>
              <p className="emergency-disclaimer">
                {t(
                  "এটি সরাসরি বিদ্যুৎ সরবরাহকারী বা জরুরি অভিযোগ গ্রহণের সেবা নয়।",
                )}
              </p>
              <nav aria-label={t("সহায়তা ও নীতিমালা")}>
                <Link to="/help">{t("সাহায্য")}</Link>
                <Link to="/sources">{t("তথ্যের উৎস")}</Link>
                <Link to="/privacy">{t("গোপনীয়তা")}</Link>
                <Link to="/progress">{l("অগ্রগতি", "Progress")}</Link>
                <Link to="/design-preview">
                  {l("নমুনা দেখুন", "View demo")}
                </Link>
                <a href="#emergency-contact">{t("যোগাযোগ")}</a>
                <a className="back-to-top" href="#main">
                  <LuChevronDown aria-hidden="true" />
                  {t("উপরে ফিরুন")}
                </a>
              </nav>
            </details>
          </footer>
        </div>
      </div>
    </Night.Provider>
  );
}
