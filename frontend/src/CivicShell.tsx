import { useSelectedArea } from "./selected-area";
import { useLanguage, usePlaceLabel } from "./language";
import {
  DisplayPreferences,
  OfflineBanner,
} from "./components/DisplayPreferences";
import { Button, ButtonLink } from "./components/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useCurrentPath, safeReturnPath } from "./navigation";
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

import { areaRoute } from "./area-route-state";
import {
  LuUserRound,
  LuCloudSun,
  LuLogIn,
  LuMoon,
  LuSun,
} from "react-icons/lu";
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
  const profile = useRef<HTMLDialogElement>(null);
  const avatar = useRef<HTMLButtonElement>(null);
  const account = useRef<HTMLDivElement>(null);
  const target = new URLSearchParams(currentPath.split("?")[1]).get("next");
  const suffix =
    target && /^\/(login|register)\?/.test(currentPath)
      ? "?next=" + encodeURIComponent(safeReturnPath(target))
      : "";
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
      account.current?.hidePopover();
      setOpenFor(null);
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
  const [path, search] = currentPath.split("?");
  const home = path === "/";
  const query = new URLSearchParams(search);
  const guest = query.get("neighborhood");
  const mobilePath = (dest: string) =>
    areaRoute(dest, guest ? undefined : area?.id, guest ?? undefined);
  const mobileNav = [
    "/",
    "/notices",
    "/areas",
    "/services",
    "/weather",
    "/dashboard",
    "/notifications",
    "/sources",
    "/help",
  ].includes(path);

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
                <svg
                  className="topbar-gridwatch-mark"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <g transform="translate(2.1 0) skewX(-10)">
                    <path
                      className="topbar-gridwatch-g"
                      d="M18.7 6.9a7.1 7.1 0 1 0 .4 9.6v-4.2h-5.6"
                      stroke="currentColor"
                      strokeWidth="3.05"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      className="topbar-gridwatch-accent"
                      d="M13.5 12.3h3.5"
                      stroke="currentColor"
                      strokeWidth="3.05"
                      strokeLinecap="round"
                    />
                  </g>
                </svg>
                <span className="brand-name topbar-gridwatch-wordmark">
                  <span className="topbar-gridwatch-grid">
                    GRID
                    <svg
                      className="topbar-gridwatch-circuit"
                      viewBox="0 0 48 9"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M1 2h7l4 5h9l4-4h13"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="41" cy="3" r="2" stroke="currentColor" />
                    </svg>
                  </span>
                  WATCH <span className="topbar-gridwatch-country">BD</span>
                </span>
              </Link>
              <nav
                className="grid-nav"
                aria-label={l("দ্রুত লিংক", "Quick links")}
                hidden={menuOpen}
              >
                {routes.slice(0, 3).map(({ to, label, Icon }) => (
                  <NavLink key={to} to={to} end={to === "/"}>
                    <Icon aria-hidden size={17} />
                    {label}
                  </NavLink>
                ))}
                <NavLink to={services + (area ? "&" : "?") + "section=reports"}>
                  <LuActivity aria-hidden size={17} />
                  {l("রিপোর্ট", "Reports")}
                </NavLink>
              </nav>
              <div className="top-actions">
                {!user && !menuOpen && (
                  <div
                    className="guest-access"
                    style={checking ? { visibility: "hidden" } : undefined}
                  >
                    <Link to={"/login" + suffix}>{l("লগইন", "Login")}</Link>
                    <Link
                      to={"/register" + suffix}
                      aria-label={l(
                        "নিবন্ধন করে অ্যাকাউন্ট খুলুন",
                        "Register a new account",
                      )}
                    >
                      {l("নিবন্ধন", "Register")}
                    </Link>
                  </div>
                )}
                {user && (
                  <div className="account-access" key={user.id}>
                    <button
                      type="button"
                      ref={avatar}
                      className="account-avatar"
                      popoverTarget="account-popup"
                      aria-label={l("আমার অ্যাকাউন্ট", "My account")}
                    >
                      {Array.from(user.display_name.trim())[0]?.toUpperCase() ||
                        "•"}
                    </button>
                    <div id="account-popup" popover="auto" ref={account}>
                      <strong>{user.display_name}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          account.current?.hidePopover();
                          profile.current?.showModal();
                        }}
                      >
                        {l("প্রোফাইল দেখুন", "View Profile")}
                      </button>
                      <button
                        type="button"
                        disabled={signingOut}
                        onClick={() => void logout()}
                      >
                        {signingOut ? t("লগআউট হচ্ছে…") : t("লগআউট")}
                      </button>
                    </div>
                    <dialog
                      ref={profile}
                      className="account-profile"
                      aria-labelledby="profile-title"
                      onClose={() => avatar.current?.focus()}
                    >
                      <h2 id="profile-title">
                        {l("আমার প্রোফাইল", "My profile")}
                      </h2>
                      <dl>
                        <dt>{l("নাম", "Name")}</dt>
                        <dd>{user.display_name}</dd>
                        <dt>{l("ইমেইল", "Email")}</dt>
                        <dd>{user.email}</dd>
                        <dt>{l("অ্যাকাউন্টের ধরন", "Account type")}</dt>
                        <dd>
                          {user.role === "admin"
                            ? l("প্রশাসক", "Administrator")
                            : l("ব্যবহারকারী", "User")}
                        </dd>
                      </dl>
                      <button
                        type="button"
                        onClick={() => profile.current?.close()}
                      >
                        {l("বন্ধ করুন", "Close")}
                      </button>
                    </dialog>
                  </div>
                )}
                <button
                  className="icon-btn"
                  id="lang-toggle"
                  aria-label={l(
                    "EN — Change language to English",
                    "বাং — বাংলায় দেখুন",
                  )}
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
                    <LuMenu aria-hidden size={17} />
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
                      {routes
                        .filter(({ to }) => !user || to !== "/login")
                        .map(({ to, label, Icon }) => (
                          <NavLink
                            to={to === "/login" ? to + suffix : to}
                            key={to}
                            end={to === "/"}
                          >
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
                        <ButtonLink
                          className="btn-primary"
                          to={"/register" + suffix}
                        >
                          {t("অ্যাকাউন্ট খুলুন")}
                        </ButtonLink>
                      )}
                    </details>
                    <div className="site-menu-emergency">
                      <LuPhone aria-hidden size={16} />
                      <a href="tel:999">{l("জরুরি ৯৯৯", "Emergency 999")}</a>
                      <span aria-hidden>·</span>
                      <a href="tel:16200">
                        {l("অভিযোগ ১৬২০০", "Complaints 16200")}
                      </a>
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
          {mobileNav && (
            <nav
              className="mobile-dock"
              aria-label={l("মোবাইল নেভিগেশন", "Mobile navigation")}
              hidden={menuOpen}
            >
              <Link
                to={mobilePath("/")}
                aria-current={home ? "page" : undefined}
              >
                <LuLayoutGrid aria-hidden />
                {l("হোম", "Home")}
              </Link>
              <Link
                to={mobilePath("/services?section=map")}
                aria-current={
                  path === "/services" && query.get("section") === "map"
                    ? "page"
                    : undefined
                }
              >
                <LuMapPin aria-hidden />
                {l("ম্যাপ", "Map")}
              </Link>
              <Link
                to={mobilePath("/services?section=reports")}
                aria-current={
                  path === "/services" && query.get("section") === "reports"
                    ? "page"
                    : undefined
                }
              >
                <LuActivity aria-hidden />
                {l("রিপোর্ট", "Reports")}
              </Link>
              <Link
                to={mobilePath("/notices")}
                aria-current={path === "/notices" ? "page" : undefined}
              >
                <LuBookOpen aria-hidden />
                {l("নোটিশ", "Notices")}
              </Link>
              {user ? (
                <button
                  type="button"
                  onClick={() => profile.current?.showModal()}
                >
                  <LuUserRound aria-hidden />
                  {l("প্রোফাইল", "Profile")}
                </button>
              ) : (
                <Link to={"/login?next=" + encodeURIComponent(currentPath)}>
                  <LuUserRound aria-hidden />
                  {l("প্রোফাইল", "Profile")}
                </Link>
              )}
            </nav>
          )}
          <footer className="site-footer" id="emergency-contact">
            <div className="footer-brand-rail">
              <div
                className="footer-outline-brand"
                aria-hidden="true"
                lang="en"
              >
                <span>
                  <span className="footer-wordmark-grid">GRID</span>WATCH
                </span>
                <sup>BD</sup>
              </div>
            </div>
            <div className="footer-main">
              <svg
                className="footer-perimeter"
                aria-hidden="true"
                focusable="false"
              >
                <rect className="footer-perimeter-dots" pathLength="100" />
              </svg>
              <div className="footer-columns">
                <section className="footer-contact-column">
                  <div className="footer-contact-heading">
                    <h2>
                      <LuPhone size={17} aria-hidden="true" />
                      {l(
                        "জরুরি যোগাযোগ ও সহায়তা",
                        "Emergency contacts and help",
                      )}
                    </h2>
                  </div>
                  <div className="emergency-nums">
                    <a
                      className="footer-call footer-call-urgent"
                      href="tel:999"
                    >
                      <span>
                        {l("জাতীয় জরুরি সেবা", "National emergency service")}
                      </span>
                      <strong>{l("৯৯৯", "999")}</strong>
                    </a>
                    <a className="footer-call" href="tel:16200">
                      <span>
                        {l(
                          "বিদ্যুৎ অভিযোগ · বিপিডিবি",
                          "Power complaints · BPDB",
                        )}
                      </span>
                      <strong>{l("১৬২০০", "16200")}</strong>
                    </a>
                  </div>

                  <details className="footer-safety">
                    <summary>
                      <LuShield size={16} aria-hidden="true" />
                      <span>
                        {l(
                          "নিরাপত্তা নির্দেশনা ও অফিসিয়াল লিংক",
                          "Safety guidance and official links",
                        )}
                      </span>
                      <LuChevronDown
                        className="footer-safety-caret"
                        size={15}
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="footer-disclosure-body">
                      <p>{t("ছেঁড়া তার বা আগুন থেকে দূরে থাকুন।")}</p>
                      <p>
                        {t(
                          "বিলে লেখা সংস্থার নাম দেখে কল করুন। গ্রাহক নম্বর ও ঠিকানা কাছে রাখুন।",
                        )}
                      </p>
                      <div className="emergency-official">
                        <h3 id="emergency-official-title">
                          {t("অফিসিয়াল পেজ")}
                        </h3>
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
                              {t(
                                "সিলেট পল্লী বিদ্যুৎ ২ · স্থানীয় অভিযোগ কেন্দ্র",
                              )}
                            </a>
                          </li>
                        </ul>
                      </div>
                      <p className="emergency-disclaimer">
                        {t(
                          "এটি সরাসরি বিদ্যুৎ সরবরাহকারী বা জরুরি অভিযোগ গ্রহণের সেবা নয়।",
                        )}
                      </p>
                    </div>
                  </details>
                </section>
                <section
                  className="footer-resources"
                  aria-labelledby="footer-resources-title"
                >
                  <div className="footer-resources-head">
                    <h3 id="footer-resources-title">
                      <LuLayoutGrid size={17} aria-hidden="true" />
                      {l(
                        "দরকারি তথ্য ও সেবা",
                        "Useful information and services",
                      )}
                    </h3>
                  </div>
                  <ul className="footer-resource-grid">
                    {[
                      {
                        to: services + (area ? "&" : "?") + "section=map",
                        Icon: LuMapPin,
                        title: l("বিদ্যুৎ মানচিত্র", "Power map"),
                        caption: l("এলাকাভিত্তিক অবস্থা", "Status by area"),
                      },
                      {
                        to: "/weather",
                        Icon: LuCloudSun,
                        title: l("আবহাওয়ার সতর্কতা", "Weather warnings"),
                        caption: l(
                          "পূর্বাভাস ও আবহাওয়া অধিদপ্তর",
                          "Forecast and official warnings",
                        ),
                      },
                      {
                        to:
                          "/notices" + (area ? "?location_id=" + area.id : ""),
                        Icon: LuBookOpen,
                        title: l(
                          "বিদ্যুৎ অফিসের নোটিশ",
                          "Power office notices",
                        ),
                        caption: l(
                          "ঘোষিত সময়সূচি ও বিজ্ঞপ্তি",
                          "Announced schedules and notices",
                        ),
                      },
                      {
                        to: "/sources",
                        Icon: LuShield,
                        title: l("তথ্যের উৎস", "Data sources"),
                        caption: l(
                          "যাচাই ও সীমাবদ্ধতা",
                          "Verification and limitations",
                        ),
                      },
                    ].map(({ to, Icon, title, caption }) => (
                      <li key={to}>
                        <Link to={to}>
                          <Icon size={18} aria-hidden="true" />
                          <span>
                            <strong>{title}</strong>
                            <small>{caption}</small>
                          </span>
                          <span
                            className="footer-resource-arrow"
                            aria-hidden="true"
                          >
                            →
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
            <div className="footer-bottom">
              <div className="footer-bottom-inner">
                <p>© 2026 GridWatch BD</p>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </Night.Provider>
  );
}
