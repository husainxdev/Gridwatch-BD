import type { areaLinks } from "../area-route-state";
import {
  LuBookOpen,
  LuChevronDown,
  LuLayoutGrid,
  LuMapPin,
  LuPhone,
  LuShield,
} from "../icons";
import { LuCloudSun } from "react-icons/lu";
import { useTranslations } from "../language";
import { Link } from "../navigation";
import { useLabels } from "../verdict/Controls";

export function SiteFooter({ links }: { links: ReturnType<typeof areaLinks> }) {
  const { l } = useLabels();
  const t = useTranslations();
  return (
    <footer className="site-footer" id="emergency-contact">
      <div className="footer-brand-rail">
        <div className="footer-outline-brand" aria-hidden="true" lang="en">
          <span>
            <span className="footer-wordmark-grid">GRID</span>WATCH
          </span>
          <sup>BD</sup>
        </div>
      </div>
      <div className="footer-main">
        <svg className="footer-perimeter" aria-hidden="true" focusable="false">
          <rect className="footer-perimeter-dots" pathLength="100" />
        </svg>
        <div className="footer-columns">
          <section className="footer-contact-column">
            <div className="footer-contact-heading">
              <h2>
                <LuPhone size={17} aria-hidden="true" />
                {l("জরুরি যোগাযোগ ও সহায়তা", "Emergency contacts and help")}
              </h2>
            </div>
            <div className="emergency-nums">
              <a className="footer-call footer-call-urgent" href="tel:999">
                <span>
                  {l("জাতীয় জরুরি সেবা", "National emergency service")}
                </span>
                <strong>{l("৯৯৯", "999")}</strong>
              </a>
              <a className="footer-call" href="tel:16200">
                <span>
                  {l("বিদ্যুৎ অভিযোগ · বিপিডিবি", "Power complaints · BPDB")}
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
                {l("দরকারি তথ্য ও সেবা", "Useful information and services")}
              </h3>
            </div>
            <ul className="footer-resource-grid">
              {[
                {
                  to: links.map,
                  Icon: LuMapPin,
                  title: l("বিদ্যুৎ মানচিত্র", "Power map"),
                  caption: l("এলাকাভিত্তিক অবস্থা", "Status by area"),
                },
                {
                  to: links.weather,
                  Icon: LuCloudSun,
                  title: l("আবহাওয়ার সতর্কতা", "Weather warnings"),
                  caption: l(
                    "পূর্বাভাস ও আবহাওয়া অধিদপ্তর",
                    "Forecast and official warnings",
                  ),
                },
                {
                  to: links.notices,
                  Icon: LuBookOpen,
                  title: l("বিদ্যুৎ অফিসের নোটিশ", "Power office notices"),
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
                    <span className="footer-resource-arrow" aria-hidden="true">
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
  );
}
