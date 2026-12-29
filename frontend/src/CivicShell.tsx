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

import { areaLinks } from "./area-route-state";
import { SiteFooter } from "./components/SiteFooter";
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
    function dismiss(event: PointerEvent | FocusEvent) {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target) &&
        !document.querySelector("dialog[open]")
      ) {
        setOpenFor(null);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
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
  const [path, search] = currentPath.split("?");
  const home = path === "/";
  const query = new URLSearchParams(search);
  const links = areaLinks(area?.id, query.get("neighborhood"));
  const routes = [
    { to: links.home, label: l("পরিস্থিতি", "Overview"), Icon: LuLayoutGrid },
    { to: "/areas", label: l("এলাকা", "Areas"), Icon: LuMapPin },
    { to: links.notices, label: l("বিজ্ঞপ্তি", "Notices"), Icon: LuBookOpen },
    { to: links.weather, label: l("আবহাওয়া", "Weather"), Icon: LuCloudSun },
    { to: "/login", label: l("লগইন", "Log in"), Icon: LuLogIn },
    { to: "/admin", label: l("অ্যাডমিন", "Admin"), Icon: LuShield },
  ];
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
                to={links.home}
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
                  <NavLink key={to} to={to} end={to === links.home}>
                    <Icon aria-hidden size={17} />
                    {label}
                  </NavLink>
                ))}
                <NavLink to={links.reports}>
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
                            end={to === links.home}
                          >
                            <Icon aria-hidden size={18} /> {label}
                          </NavLink>
                        ))}
                    </nav>
                    <details className="site-menu-more">
                      <summary>
                        {l("আরও সেবা ও সেটিংস", "More services and settings")}
                      </summary>
                      <Link to={links.services}>
                        {l("সব সেবা", "All services")}
                      </Link>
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
            data-page={path}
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
              <NavLink to={links.home} end>
                <LuLayoutGrid aria-hidden />
                {l("হোম", "Home")}
              </NavLink>
              <NavLink to={links.map}>
                <LuMapPin aria-hidden />
                {l("ম্যাপ", "Map")}
              </NavLink>
              <NavLink to={links.reports}>
                <LuActivity aria-hidden />
                {l("রিপোর্ট", "Reports")}
              </NavLink>
              <NavLink to={links.notices}>
                <LuBookOpen aria-hidden />
                {l("নোটিশ", "Notices")}
              </NavLink>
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
          <SiteFooter links={links} />
        </div>
      </div>
    </Night.Provider>
  );
}
