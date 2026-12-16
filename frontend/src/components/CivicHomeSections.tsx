import { usePlaceLabel, useTranslations } from "../language";
import { NoticeProvenance } from "./NoticeEvidence";
import type { NoticeSourceStatus } from "../evidence-types";
import { formatNumber } from "../bangla";
import { Surface, SectionHeading, ButtonLink, Badge } from "./ui";
import {
  LuActivity,
  LuArrowRight,
  LuCalendar,
  LuChevronDown,
  LuMapPin,
  LuShield,
} from "../icons";
import { shortTime, type Notice } from "../client";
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
  if (!data) return null;
  const statItems: [string, string][] = [];
  if (data.verified_areas != null && data.verified_areas > 0) {
    statItems.push([
      t("যাচাইকৃত প্রশাসনিক এলাকা"),
      t("{0}টি", number(data.verified_areas)),
    ]);
  }
  if (
    data.verified_notices != null &&
    (data.verified_notices > 0 || data.notice_source_status?.checked_at)
  ) {
    statItems.push([
      t("যাচাই করা প্রকাশিত নোটিশ"),
      t("{0}টি", number(data.verified_notices)),
    ]);
  }
  if (data.notice_source_status?.checked_at) {
    statItems.push([
      t("সর্বশেষ খোঁজা হয়েছে"),
      shortTime(data.notice_source_status.checked_at),
    ]);
  }
  const hasDailySchedule =
    data.scheduled_load_shedding_areas != null &&
    (data.scheduled_load_shedding_areas > 0 ||
      Boolean(data.notice_source_status?.checked_at));
  if (!statItems.length && !hasDailySchedule) return null;
  return (
    <div className="civic-trust" aria-label={t("উৎস ও যাচাই")}>
      {statItems.length > 0 && (
        <dl className="civic-trust-stats">
          {statItems.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {cachedAt && (
        <p className="hint civic-cached-summary">
          {t("আগের হিসাব দেখানো হচ্ছে।")} {t("শেষ দেখা হয়েছে:")}{" "}
          {shortTime(cachedAt)}
        </p>
      )}
      {hasDailySchedule && (
        <Surface as="div" className="civic-daily" data-reveal>
          <div>
            <SectionHeading>
              <LuActivity aria-hidden="true" />
              <span>
                {isDemo ? t("নমুনা · ") : ""}
                {t("আজকের ঘোষিত লোডশেডিং")}
              </span>
            </SectionHeading>
            {data.scheduled_load_shedding_areas === 0 ? (
              <Badge>{t("আজ কোনো ঘোষিত এলাকা নেই")}</Badge>
            ) : (
              <p className="civic-daily-count">
                {t("{0}টি এলাকা", number(data.scheduled_load_shedding_areas!))}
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
      )}
    </div>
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

export function CivicHowAndFaq() {
  const t = useTranslations();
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
            <span className="civic-step-number" aria-hidden="true">
              {number(1)}
            </span>
            <h3>{t("এলাকা নির্বাচন")}</h3>
            <p>{t("নাম লিখে বা তালিকা থেকে এলাকা বাছুন।")}</p>
          </li>
          <li data-reveal>
            <span className="civic-step-number" aria-hidden="true">
              {number(2)}
            </span>
            <h3>{t("আপডেট দেখুন")}</h3>
            <p>{t("ঘোষিত সময়সূচি ও সাম্প্রতিক পর্যবেক্ষণ দেখুন।")}</p>
          </li>
          <li data-reveal>
            <span className="civic-step-number" aria-hidden="true">
              {number(3)}
            </span>
            <h3>{t("রিপোর্ট করুন")}</h3>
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
        <details className="civic-faq-sources">
          <summary>
            {t("নোটিশের উৎস ও যাচাই")}
            <LuChevronDown aria-hidden="true" />
          </summary>
          <p>
            {t(
              "মূল নোটিশ, এলাকার তালিকা ও ব্যক্তিগত রিপোর্ট কীভাবে যাচাই ও পড়া হয় তা তথ্যের উৎস পাতায় দেখুন।",
            )}
          </p>
          <p className="faq-source-action">
            <Link to="/sources" className="btn btn-outline faq-source-link">
              <LuShield aria-hidden="true" />
              {t("নোটিশের উৎস ও যাচাই")}
            </Link>
          </p>
        </details>
      </section>
    </>
  );
}
