import { useSelectedArea } from "./selected-area";
import { useLanguage, usePlaceLabel } from "./language";
import {
  DisplayPreferences,
  OfflineBanner,
} from "./components/DisplayPreferences";
import { Button, ButtonLink } from "./components/ui";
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
  LuZap,
} from "./icons";
import toast from "react-hot-toast";
import { useSession } from "./session";
import { NotificationBell } from "./Notifications";

import { LuCloudSun, LuLogIn, LuMoon, LuSun } from "react-icons/lu";
import { useLabels, read, store } from "./verdict/Controls";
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

export function CivicShell({ children }: { children: ReactNode }) {
  const lang = useLanguage();
  const { locale, t } = lang;
  const { en, l } = useLabels();
  const { area } = useSelectedArea();
  const services = "/services" + (area ? "?location_id=" + area.id : "");
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(read("gw_v2_theme") === "dark"), []);
  const { user, checking, signOut } = useSession();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const currentPath = useCurrentPath();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const menuOpen = openFor === currentPath;

  useEffect(() => {
    if (!menuOpen) return;
    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target) &&
        !document.querySelector("dialog[open]")
      ) {
        setOpenFor(null);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [menuOpen]);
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
  const routes = [
    { to: "/", label: l("পরিস্থিতি", "Overview"), Icon: LuLayoutGrid },
    { to: "/areas", label: l("এলাকা", "Areas"), Icon: LuMapPin },
    { to: "/notices", label: l("বিজ্ঞপ্তি", "Notices"), Icon: LuBookOpen },
    { to: "/weather", label: l("আবহাওয়া", "Weather"), Icon: LuCloudSun },
    { to: "/login", label: l("লগইন", "Log in"), Icon: LuLogIn },
    { to: "/admin", label: l("অ্যাডমিন", "Admin"), Icon: LuShield },
  ];
  const home = currentPath.split("?")[0] === "/";
  return (
    <Night.Provider value={dark}>
      <div id="gw" data-theme={dark ? "dark" : "light"} lang={locale}>
        <div className="app-shell">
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
              <nav className="desktop-nav" aria-label={t("সরাসরি নেভিগেশন")}>
                {routes.slice(0, 4).map(({ to, label }) => (
                  <NavLink key={to} to={to} end={to === "/"}>
                    {label}
                  </NavLink>
                ))}
              </nav>
              <div className="top-actions">
                {!user && (
                  <Link className="desktop-login" to="/login">
                    {l("লগইন", "Log in")}
                  </Link>
                )}
                <button
                  className="icon-btn"
                  id="lang-toggle"
                  aria-label={l("Change language to English", "বাংলায় দেখুন")}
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
                  {dark ? (
                    <LuSun aria-hidden size={19} />
                  ) : (
                    <LuMoon aria-hidden size={19} />
                  )}
                </button>
                <div
                  className="site-menu"
                  ref={menu}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Escape" &&
                      menuOpen &&
                      !(event.target as HTMLElement).closest("dialog")
                    ) {
                      setOpenFor(null);
                      menuToggle.current?.focus();
                    }
                  }}
                >
                  <button
                    className="icon-btn"
                    type="button"
                    ref={menuToggle}
                    aria-label={
                      menuOpen ? t("মেনু বন্ধ করুন") : t("মেনু খুলুন")
                    }
                    aria-expanded={menuOpen}
                    aria-controls="site-navigation"
                    onClick={() => setOpenFor(menuOpen ? null : currentPath)}
                  >
                    <LuMenu aria-hidden size={22} />
                  </button>
                  <div
                    id="site-navigation"
                    className="site-menu-popup"
                    hidden={!menuOpen}
                    onClick={(event) => {
                      const link = (event.target as HTMLElement).closest("a");
                      if (link && !link.closest("dialog")) {
                        setOpenFor(null);
                        menuToggle.current?.focus();
                      }
                    }}
                  >
                    <nav aria-label={t("প্রধান নেভিগেশন")}>
                      {routes.map(({ to, label, Icon }) => (
                        <NavLink to={to} key={to} end={to === "/"}>
                          <Icon aria-hidden size={18} /> {label}
                        </NavLink>
                      ))}
                    </nav>
                    <details className="site-menu-more">
                      <summary>
                        {l("আরও সেবা ও সেটিংস", "More services and settings")}
                      </summary>
                      <Link to={services}>{l("সব সেবা", "All services")}</Link>
                      <NavLink to="/dashboard">
                        <LuActivity aria-hidden /> {t(" ড্যাশবোর্ড")}
                      </NavLink>
                      <NavLink to="/activities">
                        <LuCalendar aria-hidden /> {t(" কাজের সময়")}
                      </NavLink>
                      <NavLink to="/tools">
                        <LuZap aria-hidden /> {l("সরঞ্জাম", "Tools")}
                      </NavLink>
                      <NavLink to="/sources">
                        <LuShield aria-hidden /> {t(" উৎস ও তথ্যনীতি")}
                      </NavLink>
                      <NavLink to="/help">
                        <LuCircleHelp aria-hidden /> {t(" ব্যবহার নির্দেশনা")}
                      </NavLink>
                      <AreaRibbon />
                      <DisplayPreferences />
                      {checking ? null : user ? (
                        <>
                          <NavLink to="/history">
                            <LuClock aria-hidden /> {t(" আমার ইতিহাস")}
                          </NavLink>
                          <NotificationBell userId={user.id} />
                          <Button
                            className="btn-outline"
                            disabled={signingOut}
                            onClick={() => void logout()}
                          >
                            {signingOut ? t("লগআউট হচ্ছে…") : t("লগআউট")}
                          </Button>
                        </>
                      ) : (
                        <ButtonLink className="btn-primary" to="/register">
                          {t("অ্যাকাউন্ট খুলুন")}
                        </ButtonLink>
                      )}
                    </details>
                    <div className="site-menu-emergency">
                      <LuPhone aria-hidden size={16} />
                      <a href="tel:999">{l("জরুরি ৯৯৯", "Emergency 999")}</a>
                      <span aria-hidden>·</span>
                      <span>
                        {l(
                          "অভিযোগ: নম্বর যাচাই বাকি",
                          "Complaints: number pending confirmation",
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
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
            <div className="footer-sources">
              <p>
                {l(
                  "আবহাওয়া: Open-Meteo, সতর্কতা: BMD, নোটিশ: বিদ্যুৎ অফিস",
                  "Weather: Open-Meteo, warnings: BMD, notices: power office",
                )}
              </p>
              <p>
                {l(
                  "মানুষের রিপোর্ট সরকারি তথ্য নয়।",
                  "Community reports are unofficial.",
                )}{" "}
                · <Link to={services}>{l("সব সেবা", "All services")}</Link>
              </p>
            </div>
            <div className="emergency-nums">
              <a href="tel:999">{l("জরুরি ৯৯৯", "Emergency 999")}</a>
              <span>
                {l(
                  "অভিযোগ: নম্বর যাচাই বাকি",
                  "Complaints: number pending confirmation",
                )}
              </span>
            </div>

            <details>
              <summary>{t("আরও দেখুন")}</summary>
              <p>{t("ছেঁড়া তার বা আগুন থেকে দূরে থাকুন।")}</p>
              <p>
                {t(
                  "বিলে লেখা সংস্থার নাম দেখে কল করুন। গ্রাহক নম্বর ও ঠিকানা কাছে রাখুন।",
                )}
              </p>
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
                <Link to="/?preview=sample">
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
