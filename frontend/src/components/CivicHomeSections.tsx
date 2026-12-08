import { usePlaceLabel, useTranslations } from "../language";
import { NoticeProvenance } from "./NoticeEvidence";
import type { NoticeSourceStatus } from "../evidence-types";
import { formatNumber } from "../bangla";
import {
  Surface,
  SectionHeading,
  ButtonLink,
  Badge,
  Button,
  EmptyState,
} from "./ui";
import {
  LuActivity,
  LuArrowRight,
  LuRefreshCw,
  LuBookOpen,
  LuCalendar,
  LuChevronDown,
  LuClipboard,
  LuInfo,
  LuMapPin,
  LuShield,
  LuZap,
} from "../icons";
import { shortTime, type Notice } from "../client";
import { useSelectedArea } from "../selected-area";
import { Link } from "../navigation";

export type HomeSummary = {
  quick_cities: string[];
  scheduled_area_names: string[];
  verified_areas: number | null;
  verified_notices: number | null;
  scheduled_load_shedding_areas: number | null;
  notice_source_status?: NoticeSourceStatus;
};

const number = (value: number) => formatNumber(value);

export function CivicTrust({
  data,
  isDemo,
  cachedAt,
}: {
  data: HomeSummary | null;
  isDemo: boolean;
  cachedAt: string | null;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  return (
    <section
      className="civic-trust civic-section"
      aria-label={t("উৎস ও যাচাই")}
    >
      <Surface as="div" className="civic-source-strip" data-reveal>
        <Link to="/sources">
          <LuShield aria-hidden="true" />
          {t(" মূল প্রকাশকের নোটিশ")}
        </Link>
        <div aria-label={t("পরিচিত প্রকাশকের উদাহরণ")}>
          <span>{t("পিডিবি")}</span>
          <span>{t("ডেসকো")}</span>
          <span>{t("সিলেট পল্লী বিদ্যুৎ সমিতি")}</span>
        </div>
        <small>{t("প্রকাশকের উদাহরণ · সরাসরি তথ্যফিড নয়")}</small>
      </Surface>
      {data && (
        <>
          <dl className="civic-trust-stats">
            <div>
              <dt>{t("যাচাইকৃত প্রশাসনিক এলাকা")}</dt>
              <dd>
                {data.verified_areas != null
                  ? t("{0}টি", number(data.verified_areas))
                  : t("এখনো তথ্য নেই")}
              </dd>
            </div>
            <div>
              <dt>{t("যাচাই করা প্রকাশিত নোটিশ")}</dt>
              <dd>
                {data.verified_notices != null
                  ? t("{0}টি", number(data.verified_notices))
                  : t("এখনো তথ্য নেই")}
              </dd>
            </div>
            <div>
              <dt>{t("সর্বশেষ খোঁজা হয়েছে")}</dt>
              <dd>
                {data.notice_source_status?.checked_at
                  ? shortTime(data.notice_source_status.checked_at)
                  : t("এখনো তথ্য নেই")}
              </dd>
            </div>
          </dl>
          {cachedAt && (
            <p className="hint civic-cached-summary">
              {t("আগের হিসাব দেখানো হচ্ছে।")} {t("শেষ দেখা হয়েছে:")}{" "}
              {shortTime(cachedAt)}
            </p>
          )}
          <Surface as="div" className="civic-daily" data-reveal>
            <div>
              <SectionHeading>
                <LuActivity aria-hidden="true" />
                <span>
                  {isDemo ? t("নমুনা · ") : ""}
                  {t("আজকের ঘোষিত লোডশেডিং")}
                </span>
              </SectionHeading>
              {data.scheduled_load_shedding_areas == null ? (
                <Badge>{t("এখনো তথ্য নেই")}</Badge>
              ) : (
                <p className="civic-daily-count">
                  {t("{0}টি এলাকা", number(data.scheduled_load_shedding_areas))}
                </p>
              )}
              {!!data.scheduled_area_names?.length && (
                <p>
                  {data.scheduled_area_names
                    .map((name) => placeLabel(name))
                    .join(" · ")}
                </p>
              )}
              <p>
                {t(
                  "আজকের প্রকাশিত সময়সূচির হিসাব। বাস্তব বিভ্রাটের প্রমাণ নয়।",
                )}
              </p>
            </div>
            <ButtonLink className="btn-outline" to="/notices">
              {t("সময়সূচি দেখুন ")}
              <LuArrowRight aria-hidden="true" />
            </ButtonLink>
          </Surface>
        </>
      )}
    </section>
  );
}

export function CivicQuickAccess({ activities }: { activities: string }) {
  const t = useTranslations();
  return (
    <nav className="civic-quick civic-section" aria-label={t("দ্রুত লিংক")}>
      <Link to="/notices" data-reveal>
        <LuCalendar className="civic-feature-icon" aria-hidden="true" />
        <span>
          <strong>{t("নোটিশ ও সময়সূচি")}</strong>
          <small>{t("প্রকাশিত ঘোষণা ও মূল উৎস দেখুন।")}</small>
        </span>
        <LuArrowRight aria-hidden="true" />
      </Link>
      <Link to={activities} data-reveal>
        <LuClipboard className="civic-feature-icon" aria-hidden="true" />
        <span>
          <strong>{t("কাজের সময় মিলিয়ে নিন")}</strong>
          <small>
            {t("ঘোষিত বিদ্যুৎ বন্ধের সঙ্গে আপনার পরিকল্পনা মিলিয়ে দেখুন।")}
          </small>
        </span>
        <LuArrowRight aria-hidden="true" />
      </Link>
    </nav>
  );
}

export function CivicNoticeCard({ notice }: { notice: Notice }) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const schedule = notice.schedule;
  const areas = schedule?.coverage
    ?.map((area) => placeLabel(area.name_bn))
    .filter(Boolean);
  return (
    <Surface as="article" className="civic-notice" data-reveal>
      <div className="civic-notice-badges">
        <Badge>{schedule?.category_label ?? t("ঘোষণা")}</Badge>
        {schedule?.status_badge && <Badge>{t(schedule.status_badge)}</Badge>}
      </div>
      <h3>{notice.title}</h3>
      <p>
        <LuMapPin aria-hidden="true" />{" "}
        {areas?.length
          ? areas.join(" · ")
          : placeLabel(schedule?.location_name) || t("এলাকা উল্লেখ নেই")}
      </p>
      {schedule && (
        <p>
          <LuCalendar aria-hidden="true" /> {shortTime(schedule.starts_at)} —{" "}
          {shortTime(schedule.ends_at)}
        </p>
      )}
      <NoticeProvenance notice={notice} />
    </Surface>
  );
}

export function CivicNoticeEmpty() {
  const t = useTranslations();
  const { open } = useSelectedArea();
  return (
    <div className="civic-empty-grid">
      <EmptyState
        icon={LuBookOpen}
        title={t("এখনো কোনো নোটিশ প্রকাশিত হয়নি।")}
        action={{
          label: t("এলাকা নির্বাচন করুন"),
          onClick: (event) => open(event.currentTarget),
        }}
      >
        {t("আপনার এলাকা নির্বাচন করলে এখানে প্রকাশিত আপডেট দেখতে পাবেন।")}
      </EmptyState>
      <Surface
        as="article"
        className="civic-notice civic-example"
        aria-label={t("নমুনা নোটিশ")}
      >
        <div className="civic-notice-badges">
          <Badge>{t("নমুনা")}</Badge>
          <Badge>{t("রক্ষণাবেক্ষণ")}</Badge>
        </div>
        <h3>{t("বিতরণ লাইন রক্ষণাবেক্ষণ")}</h3>
        <p>
          <LuMapPin aria-hidden="true" />
          {t(" উদাহরণ: শেখঘাট, সিলেট")}
        </p>
        <p>
          <LuCalendar aria-hidden="true" />
          {t(" সকাল ১০টা – দুপুর ১২টা")}
        </p>
        <p>
          <LuInfo aria-hidden="true" />
          {t(" কেবল নোটিশের বিন্যাস দেখানো হয়েছে।")}
        </p>
      </Surface>
    </div>
  );
}

const faq = [
  [
    "ঘোষিত সময়সূচি আর বাস্তব বিভ্রাট কি এক?",
    "ঘোষিত সময়সূচি একটি পরিকল্পনা। বিদ্যুৎ বন্ধ বা ফেরার খবরের জন্য আলাদা পর্যবেক্ষণ প্রয়োজন।",
  ],
  [
    "নোটিশের উৎস কোথায় পাব?",
    "প্রকাশিত নোটিশের ‘মূল উৎস’ লিংক থেকে প্রকাশকের ঘোষণা দেখুন।",
  ],
  [
    "আমার সংযোগের রিপোর্ট কীভাবে দেব?",
    "প্রবেশ করে ড্যাশবোর্ডে যাচাইকৃত এলাকা বাছুন, তারপর নিজের সংযোগের অবস্থার উপযুক্ত বাটন চাপুন।",
  ],
  [
    "এলাকা খুঁজে না পেলে কী করব?",
    "বাংলা বা ইংরেজিতে নামের অংশ লিখে খুঁজুন। উপজেলা, ইউনিয়ন, গ্রাম ও মহল্লার বড় তালিকাও দেখতে পারেন।",
  ],
  [
    "জরুরি সমস্যায় কোথায় যোগাযোগ করব?",
    "ঝুঁকিপূর্ণ তার বা দুর্ঘটনার জন্য আপনার বিদ্যুৎ সরবরাহকারী বা জরুরি সেবার সঙ্গে যোগাযোগ করুন।",
  ],
];

export function CivicHowAndFaq({
  report,
  signedIn,
}: {
  report: string;
  signedIn: boolean;
}) {
  const t = useTranslations();
  const { open } = useSelectedArea();
  return (
    <>
      <section
        className="civic-section civic-how"
        aria-labelledby="civic-how-title"
      >
        <SectionHeading id="civic-how-title" tabIndex={-1}>
          {t("কীভাবে কাজ করে")}
        </SectionHeading>
        <ol>
          <li data-reveal>
            <LuMapPin aria-hidden="true" />
            <h3>
              <span className="civic-step-number">১</span> {t("এলাকা নির্বাচন")}
            </h3>
            <p>{t("নাম লিখে বা তালিকা থেকে এলাকা বাছুন।")}</p>
          </li>
          <li data-reveal>
            <LuRefreshCw aria-hidden="true" />
            <h3>
              <span className="civic-step-number">২</span> {t("আপডেট দেখুন")}
            </h3>
            <p>{t("ঘোষিত সময়সূচি ও সাম্প্রতিক পর্যবেক্ষণ দেখুন।")}</p>
          </li>
          <li data-reveal>
            <LuZap aria-hidden="true" />
            <h3>
              <span className="civic-step-number">৩</span> {t("রিপোর্ট করুন")}
            </h3>
            <p>{t("নিজের সংযোগের অবস্থার খবর জানান।")}</p>
          </li>
        </ol>
      </section>
      <section
        className="civic-section civic-faq"
        aria-labelledby="civic-faq-title"
      >
        <SectionHeading id="civic-faq-title" tabIndex={-1}>
          {t("সাধারণ প্রশ্ন")}
        </SectionHeading>
        {faq.slice(0, 4).map(([question, answer], index) => (
          <details key={question} open={index === 0 ? true : undefined}>
            <summary>
              {t(question)}
              <LuChevronDown aria-hidden="true" />
            </summary>
            <p>{t(answer)}</p>
          </details>
        ))}
      </section>
      <Surface
        className="civic-section civic-report-banner"
        data-reveal
        aria-labelledby="civic-report-title"
      >
        <div>
          <SectionHeading id="civic-report-title">
            {t("বিদ্যুৎ বিভ্রাটের খবর দিন")}
          </SectionHeading>
          <p>{t("নিজের সংযোগের পর্যবেক্ষণ জমা দিন।")}</p>
        </div>
        <div className="inline-actions">
          <ButtonLink className="btn-primary" to={report}>
            {signedIn ? t("রিপোর্ট করুন") : t("রিপোর্ট দিতে প্রবেশ করুন")}{" "}
            <LuArrowRight aria-hidden="true" />
          </ButtonLink>
          <Button
            className="btn-outline"
            type="button"
            onClick={(event) => open(event.currentTarget)}
          >
            {t("এখনই এলাকা বাছুন")}
          </Button>
        </div>
      </Surface>
    </>
  );
}
