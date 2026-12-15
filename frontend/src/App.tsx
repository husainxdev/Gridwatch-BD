import { PageMotion } from "./components/PageMotion";
import { displayDigits, subscribeNumerals, getNumeralStyle } from "./bangla";
import { useSelectedArea } from "./selected-area";
import { useLanguage, usePlaceLabel } from "./language";
import {
  DisplayPreferences,
  OfflineBanner,
} from "./components/DisplayPreferences";
import { Button, ButtonLink, SectionHeading } from "./components/ui";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Link, NavLink, useCurrentPath } from "./navigation";
import {
  LuActivity,
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuClock,
  LuChevronDown,
  LuPhone,
  LuLayoutGrid,
  LuCircleHelp,
  LuCircleAlert,
  LuMenu,
  LuMapPin,
  LuSearch,
  LuShield,
  LuX,
  LuZap,
} from "./icons";
import toast from "react-hot-toast";
import { useSession } from "./session";
import { NotificationBell } from "./Notifications";

export { Overview } from "./Overview";
export { Sources, Help as Roadmap } from "./SitePages";

function ServiceBar() {
  const { locale, choose, t } = useLanguage();
  const { user } = useSession();
  return (
    <div className="service-bar">
      <nav aria-label={t("সহায়ক লিংক")}>
        <div>
          <NavLink to="/areas">{t("এলাকা খুঁজুন")}</NavLink>
          <NavLink to="/tools">{t("বিদ্যুৎ ও পরিকল্পনার সরঞ্জাম")}</NavLink>
          <NavLink to="/help">{t("ব্যবহার নির্দেশনা")}</NavLink>
          <NavLink to="/sources">{t("তথ্যের উৎস")}</NavLink>
        </div>
        <div>
          {user?.role === "admin" && (
            <NavLink to="/admin">{t("অ্যাডমিন")}</NavLink>
          )}
          {user ? (
            <NavLink to="/history">{t("আমার ইতিহাস")}</NavLink>
          ) : (
            <NavLink to="/register">{t("অ্যাকাউন্ট খুলুন")}</NavLink>
          )}
        </div>
        <div>
          <button
            lang="bn"
            aria-label={t("বাংলায় দেখুন")}
            aria-pressed={locale === "bn"}
            onClick={() => choose("bn")}
          >
            বাংলা
          </button>
          <button
            lang="en"
            aria-label="View in English"
            aria-pressed={locale === "en"}
            onClick={() => choose("en")}
          >
            English
          </button>
        </div>
      </nav>
    </div>
  );
}
function LocationNote() {
  const { area } = useSelectedArea();
  const place = usePlaceLabel();
  const { t } = useLanguage();
  return (
    <div className="location-note">
      <span>
        {t("বিদ্যুৎ অফিসের নোটিশ ও এলাকার মানুষের রিপোর্ট আলাদা করে দেখুন।")}
      </span>
      <strong>
        {area
          ? t("নির্বাচিত: {0}", place(area.name_bn, area.name_en))
          : t("এলাকা বাছলে এখানেই তার নাম দেখবেন।")}
      </strong>
    </div>
  );
}
function AreaRibbon() {
  const { area, open, loading } = useSelectedArea();
  const place = usePlaceLabel();
  const { t } = useLanguage();
  return (
    <div className="area-ribbon">
      <Button
        type="button"
        aria-haspopup="dialog"
        disabled={loading}
        className="header-area"
        onClick={(e) => open(e.currentTarget)}
      >
        <LuMapPin aria-hidden="true" />
        <span>
          {area ? place(area.name_bn, area.name_en) : t("আপনার এলাকা বাছুন")}
        </span>
        <LuChevronDown aria-hidden="true" />
      </Button>
    </div>
  );
}

export default function App({ children }: { children: ReactNode }) {
  const { locale, t } = useLanguage();
  const digits = useSyncExternalStore(subscribeNumerals, getNumeralStyle, () =>
    locale === "en" ? ("latin" as const) : ("bangla" as const),
  );
  const { user, checking, signOut } = useSession();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const desktopToggle = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const check = () => setScrolled(window.scrollY > 4);
    check();
    window.addEventListener("scroll", check, { passive: true });
    const desktop = window.matchMedia("(min-width: 901px)");
    const closeDrawer = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeDrawer);
    return () => {
      window.removeEventListener("scroll", check);
      desktop.removeEventListener("change", closeDrawer);
    };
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
      <NavLink to="/areas">
        <LuMapPin aria-hidden="true" />
        {t(" এলাকা খুঁজুন")}
      </NavLink>
      <NavLink to="/history">
        <LuClock aria-hidden="true" />
        {t(" আমার ইতিহাস")}
      </NavLink>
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
  return (
    <>
      <PageMotion />
      <a className="skip-link" href="#main">
        {t("মূল তথ্যে যান")}
      </a>
      <ServiceBar />
      <div className="app">
        <LocationNote />
        <header
          className={`site-header civic-header${scrolled ? " is-scrolled" : ""}`}
        >
          <div className="site-header-inner">
            <Link to="/" className="brand" aria-label={t("GridWatch BD — হোম")}>
              <span className="brand-icon">
                <LuZap aria-hidden="true" />
              </span>
              <span>
                GridWatch <b>BD</b>
              </span>
            </Link>
            <nav className="civic-main-nav" aria-label={t("প্রধান নেভিগেশন")}>
              {primaryLinks}
              <div
                className="civic-more"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget))
                    setOpenFor(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && menuOpen) {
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
                  onClick={() => setOpenFor(null)}
                >
                  {moreLinks}
                </div>
              </div>
            </nav>

            {checking && (
              <span className="sr-only" role="status">
                {t("সেশন যাচাই হচ্ছে…")}
              </span>
            )}
            <div
              className="account-actions"
              data-checking={checking || undefined}
            >
              <DisplayPreferences />
              <AreaRibbon />
              {user ? (
                <>
                  <span className="account-name" title={user.display_name}>
                    {user.display_name.trim().split(/\s+/)[0]}
                  </span>
                  <NotificationBell userId={user.id} />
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
                    {t("প্রবেশ")}
                  </Link>
                  <ButtonLink className="btn-sm btn-primary" to="/register">
                    {t("অ্যাকাউন্ট খুলুন")}
                  </ButtonLink>
                </>
              )}
            </div>
            <a
              className="btn emergency-header-link"
              title={t("জরুরি কল")}
              href="#emergency-contact"
            >
              <LuPhone aria-hidden="true" />
              <span>{t("জরুরি কল")}</span>
            </a>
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
                {moreLinks}
              </nav>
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
        <main id="main" data-page={currentPath.split("?")[0]} tabIndex={-1}>
          {children}
        </main>
        <footer className="site-footer civic-footer">
          <section
            id="emergency-contact"
            className="emergency-redesign"
            aria-labelledby="emergency-title"
            lang={locale}
            tabIndex={-1}
          >
            <div className="emergency-heading">
              <h2 id="emergency-title">{t("জরুরি যোগাযোগ")}</h2>
              <p>
                {t(
                  "বিলে লেখা সংস্থার নাম দেখে কল করুন। গ্রাহক নম্বর ও ঠিকানা কাছে রাখুন।",
                )}
              </p>
            </div>
            <a
              className="emergency-danger-link"
              href="tel:999"
              aria-label={
                t("তাৎক্ষণিক বিপদ") +
                " · " +
                t("কল করুন {0}", displayDigits("999", digits))
              }
            >
              <div className="emergency-danger-copy">
                <LuCircleAlert aria-hidden="true" />
                <div>
                  <h3>{t("তাৎক্ষণিক বিপদ")}</h3>
                  <p>{t("ছেঁড়া তার বা আগুন থেকে দূরে থাকুন।")}</p>
                </div>
              </div>
              <strong className="emergency-danger-call emergency-number">
                {displayDigits("999", digits)}
              </strong>
            </a>
            <ul className="emergency-provider-grid">
              {[
                ["বিপিডিবি", "সিলেট শহরের গ্রাহক", "16200"],
                ["পল্লী বিদ্যুৎ", "সিলেট সমিতি ১ ও ২", "16899"],
                ["বিদ্যুৎ বিভাগ", "কেন্দ্রীয় সেবা", "16999"],
              ].map(([name, note, number]) => (
                <li key={number}>
                  <a className="emergency-provider" href={`tel:${number}`}>
                    <div className="emergency-provider-copy">
                      <h3>{t(name)}</h3>
                      <p>{t(note)}</p>
                      <strong className="emergency-number">
                        {displayDigits(number, digits)}
                      </strong>
                    </div>
                    <span className="emergency-provider-call">
                      {t("কল করুন")} <LuArrowRight aria-hidden="true" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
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
          </section>
          <nav aria-label={t("সহায়তা ও নীতিমালা")}>
            <Link to="/help">{t("সাহায্য")}</Link>
            <Link to="/sources">{t("তথ্যের উৎস")}</Link>
            <Link to="/privacy">{t("গোপনীয়তা")}</Link>
            <a href="#emergency-contact">{t("যোগাযোগ")}</a>
            <a className="back-to-top" href="#main">
              <LuChevronDown aria-hidden="true" />
              {t("উপরে ফিরুন")}
            </a>
          </nav>
        </footer>
        <nav className="civic-mobile-bottom" aria-label={t("মোবাইল নেভিগেশন")}>
          <Link to="/#home-area-search">
            <LuSearch aria-hidden="true" />
            <span>{t("খুঁজুন")}</span>
          </Link>
          <NavLink to="/notices">
            <LuBookOpen aria-hidden="true" />
            <span>{t("নোটিশ")}</span>
          </NavLink>
          <Link to="/#quick-report">
            <LuZap aria-hidden="true" />
            <span>{t("রিপোর্ট")}</span>
          </Link>
          <a href="#emergency-contact">
            <LuPhone aria-hidden="true" />
            <span>{t("কল")}</span>
          </a>
        </nav>
      </div>
    </>
  );
}
