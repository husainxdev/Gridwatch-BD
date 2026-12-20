"use client";

import { SylhetOfficeArchive } from "./SylhetOfficeArchive";
import { useTranslations } from "./language";
import { useId, useState } from "react";
import { AreaPageBanner } from "./components/AreaControl";
import { ElectricityFacts } from "./components/ElectricityFacts";
import { SkeletonLine } from "./components/Skeleton";
import { formatNumber, banglaDigits } from "./bangla";
import { shortTime } from "./client";
import { usePolling } from "./polling";
import { useSelectedArea } from "./selected-area";
import {
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuChevronDown,
  LuCircleCheck,
  LuMapPin,
  LuUsers,
} from "./icons";
import {
  Card,
  Button,
  PageBanner,
  PageHeading,
  ButtonLink,
  SectionHeading,
  Surface,
} from "./components/ui";

const questions = [
  [
    "এলাকা খুঁজে পাচ্ছি না কেন?",
    "বাংলা বা ইংরেজি নামে খুঁজুন, অথবা বিভাগ থেকে ছোট এলাকা বেছে নিন। যাচাই করা এলাকা না থাকলে রিপোর্ট দেওয়া যাবে না। তালিকায় না থাকা মানে সেখানে বিদ্যুৎ আছে বা নেই—কোনোটিই নয়।",
  ],
  [
    "সময়সূচি শেষ, তবু বিদ্যুৎ নেই—কী করব?",
    "ঘোষিত শেষ সময় বিদ্যুৎ ফেরার নিশ্চয়তা নয়। ড্যাশবোর্ডে নিজের সংযোগের জন্য ‘আমার এখনো আসেনি’ রিপোর্ট দিন। ঝুঁকিপূর্ণ তার বা দুর্ঘটনার ক্ষেত্রে সরবরাহকারীর সঙ্গে যোগাযোগ করুন।",
  ],
  [
    "আমার রিপোর্ট কি পুরো এলাকার অবস্থা বদলে দেয়?",
    "না। রিপোর্ট আপনার সংযোগের অভিজ্ঞতা। অন্যের বিদ্যুৎ ফেরার রিপোর্ট আপনার চলমান ব্যক্তিগত বিভ্রাট শেষ করে না। আপনার সংযোগে ফিরলে নিজে ‘বিদ্যুৎ ফিরেছে’ জানান।",
  ],
  [
    "সময় মিলে গেলে কি কাজ করা অসম্ভব?",
    "কাজের সময়ের সঙ্গে ঘোষিত সময়সূচির মিল সম্ভাব্য বাধা বোঝায়। এটি বাস্তব বিভ্রাটের নিশ্চয়তা নয়। ঘোষণা সংশোধিত হলে আবার মিলিয়ে দেখুন।",
  ],
  [
    "ইতিহাসে পুরো দিনের হিসাব নেই কেন?",
    "ইতিহাস শুধু আপনার গ্রহণযোগ্য রেকর্ড থেকে তৈরি। শুরুর বা ফেরার সময় অজানা থাকলে তা অজানাই থাকে। আলাদা বাড়ির সময় যোগ করে এলাকার মোট বিভ্রাটের সময় বলা হয় না।",
  ],
  [
    "পাসওয়ার্ড রিসেটের ইমেইল পাচ্ছি না",
    "ইমেইলের বানান ও অবাঞ্ছিত ইমেইলের ফোল্ডার দেখুন। লিংক পেলে সেটি একবার ব্যবহার করা যায়। নতুন পাসওয়ার্ড সেট হলে আগের সেশন বন্ধ হয়; আবার প্রবেশ করুন। ইমেইল সেবা কনফিগার করা না থাকলে রিসেট পাঠানো সম্ভব হবে না।",
  ],
];
function Accordion({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <Surface as="div" className="civic-accordion">
      <Button
        type="button"
        className="btn-ghost"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        {title}
        <LuChevronDown aria-hidden="true" />
      </Button>
      <div id={id} hidden={!expanded}>
        {children}
      </div>
    </Surface>
  );
}

export function Help() {
  const t = useTranslations();
  const { open } = useSelectedArea();
  return (
    <>
      <AreaPageBanner section={t("সহায়তা")}>
        <PageHeading>{t("ব্যবহার নির্দেশনা")}</PageHeading>
        <p>{t("শুরু করুন তিনটি সহজ ধাপে।")}</p>
      </AreaPageBanner>
      <div className="help-steps">
        <Surface className="panel help-step">
          <LuMapPin aria-hidden="true" />
          <SectionHeading>{t("১. এলাকা বাছুন")}</SectionHeading>
          <p>{t("এলাকার নাম লিখে খুঁজুন বা বিভাগ থেকে ধাপে ধাপে বাছুন।")}</p>
          <Button
            className="btn-outline"
            type="button"
            onClick={(event) => open(event.currentTarget)}
          >
            {t("এলাকা বাছুন ")}
            <LuArrowRight aria-hidden="true" />
          </Button>
        </Surface>
        <Surface className="panel help-step">
          <LuBookOpen aria-hidden="true" />
          <SectionHeading>{t("২. সংযোগের খবর জানান")}</SectionHeading>
          <p>
            {t(
              "ড্যাশবোর্ডে নিজের সংযোগে বিদ্যুৎ আছে কি না জানান। ঘোষিত সময় ও মূল উৎসও দেখুন।",
            )}
          </p>
          <ButtonLink to="/dashboard" className="btn-outline">
            {t("আমার ড্যাশবোর্ড ")}
            <LuArrowRight aria-hidden="true" />
          </ButtonLink>
        </Surface>
        <Surface className="panel help-step">
          <LuCalendar aria-hidden="true" />
          <SectionHeading>{t("৩. কাজের সময় মেলান")}</SectionHeading>
          <p>{t("কাজের সময় সংরক্ষণ করে প্রকাশিত সূচির সঙ্গে মিলিয়ে নিন।")}</p>
          <ButtonLink to="/activities" className="btn-outline">
            {t("কাজের সময় ")}
            <LuArrowRight aria-hidden="true" />
          </ButtonLink>
        </Surface>
      </div>
      <section className="faq civic-wide-faq" aria-labelledby="faq-title">
        <SectionHeading id="faq-title">{t("সাধারণ প্রশ্ন")}</SectionHeading>
        {questions.map(([question, answer]) => (
          <Accordion key={question} title={t(question)}>
            <p>{t(answer)}</p>
          </Accordion>
        ))}
      </section>
      <Surface className="civic-report-banner">
        <div>
          <SectionHeading>{t("আপনার এলাকার তথ্য দেখুন")}</SectionHeading>
        </div>
        <Button
          className="btn-primary"
          type="button"
          onClick={(event) => open(event.currentTarget)}
        >
          {t("এখনই এলাকা বাছুন")}
        </Button>
      </Surface>
    </>
  );
}

type DirectorySummary = {
  available: boolean;
  counts: { portal?: number; census2022?: number };
  districts: number;
  pending: number;
  sources: {
    id: string;
    title: string;
    url: string;
    last_checked_at: string | null;
  }[];
};
export function Sources() {
  const t = useTranslations();
  const directory = usePolling<DirectorySummary>(
    "/api/directory/summary",
    "public",
  );
  const data = directory.data?.available ? directory.data : null;
  return (
    <>
      <AreaPageBanner section={t("তথ্য ও যাচাই")}>
        <PageHeading>{t("তথ্যের উৎস ও সীমাবদ্ধতা")}</PageHeading>
        <p>
          {t("মূল নোটিশ, এলাকার তালিকা ও ব্যক্তিগত রিপোর্ট কীভাবে পড়বেন।")}
        </p>
      </AreaPageBanner>
      <section
        className="source-stat-grid"
        aria-label={t("এলাকার তালিকার হিসাব")}
      >
        {[
          [t("জেলা"), data?.districts],
          [t("পোর্টাল রেকর্ড"), data?.counts.portal],
          [t("যাচাই বাকি"), data?.pending],
        ].map(([label, count]) => (
          <Card key={label} title={label}>
            {directory.loading ? (
              <SkeletonLine width="short" />
            ) : typeof count === "number" ? (
              <strong>{formatNumber(count)}</strong>
            ) : (
              t("তথ্য নেই")
            )}
          </Card>
        ))}
      </section>
      <section className="civic-wide-faq" aria-labelledby="directory-notes">
        <SectionHeading id="directory-notes">
          {t("এলাকার তালিকা")}
        </SectionHeading>
        <Accordion title={t("আগের জনগণনার তালিকা · বিস্তারিত দেখুন")}>
          <p>
            {t("২০২২ সালে মানুষ গণনার জন্য তৈরি সিলেট জেলার পুরোনো তালিকায়")}{" "}
            {data?.counts.census2022
              ? t(
                  "{0}টি স্থানের নাম আছে।",
                  formatNumber(data.counts.census2022),
                )
              : t("স্থানের নাম সংগ্রহ করা হয়েছিল।")}{" "}
            {t(
              "এটি দিয়ে বর্তমান ওয়ার্ড বা কোন বিদ্যুৎ লাইন কোথায় যায়, তা ঠিক করা হয় না।",
            )}
          </p>
        </Accordion>
        <Accordion title={t("এলাকার নাম ও যাচাই · বিস্তারিত দেখুন")}>
          <p>
            {t(
              "কিছু নাম সরকারি তালিকায় শুধু বাংলায় বা শুধু ইংরেজিতে আছে। যে নামগুলো মূল তালিকার সঙ্গে মেলেনি, সেগুলোতে যাচাই বাকি দেখানো হয়।",
            )}
          </p>
        </Accordion>
        <ButtonLink to="/areas" className="btn-outline">
          {t("এলাকার তালিকা দেখুন ")}
          <LuArrowRight aria-hidden="true" />
        </ButtonLink>
      </section>
      <SylhetOfficeArchive />
      <ButtonLink to="/research" className="btn-outline">
        সিলেট গবেষণা ও বাংলা অডিও · Research
      </ButtonLink>
      <section aria-labelledby="meaning-title">
        <SectionHeading id="meaning-title">
          {t("তিন ধরনের তথ্য, তিনটি অর্থ")}
        </SectionHeading>
        <div className="source-stat-grid">
          {[
            [
              LuCalendar,
              t("ঘোষিত সময়সূচি"),
              t("সরবরাহকারীর প্রকাশিত পরিকল্পনা।"),
              t("সময় শেষ হলেই বিদ্যুৎ ফিরেছে, এমন প্রমাণ।"),
            ],
            [
              LuUsers,
              t("ব্যক্তিগত রিপোর্ট"),
              t("একটি সংযোগের অভিজ্ঞতা।"),
              t("পুরো এলাকার বিদ্যুৎ পরিস্থিতি।"),
            ],
            [
              LuCircleCheck,
              t("যাচাইকৃত ঘটনা"),
              t("প্রমাণ দেখে পর্যালোচনা করা বিভ্রাট।"),
              t("প্রমাণ ছাড়া বিদ্যুৎ ফেরার খবর।"),
            ],
          ].map(([Icon, title, meaning, limit]) => {
            const Graphic = Icon as typeof LuCalendar;
            return (
              <Surface className="panel help-step" key={String(title)}>
                <Graphic aria-hidden="true" />
                <SectionHeading>{String(title)}</SectionHeading>
                <dl>
                  <dt>{t("এর মানে")}</dt>
                  <dd>{String(meaning)}</dd>
                  <dt>{t("এর মানে নয়")}</dt>
                  <dd>{String(limit)}</dd>
                </dl>
              </Surface>
            );
          })}
        </div>
      </section>
      <Card title={t("নোটিশের উৎস কীভাবে দেখবেন?")}>
        <ol>
          <li>{t("এলাকা বেছে নিয়ে নোটিশ খুলুন।")}</li>
          <li>{t("প্রকাশকের নাম ও যাচাইয়ের চিহ্ন দেখুন।")}</li>
          <li>{t("মূল উৎস খুলে প্রকাশের সময় ও ঘোষিত সময় মিলিয়ে নিন।")}</li>
        </ol>
        <ButtonLink to="/notices" className="btn-outline">
          {t("নোটিশ দেখুন ")}
          <LuArrowRight aria-hidden="true" />
        </ButtonLink>
      </Card>
      <Card title={t("এলাকার তালিকার মূল উৎস")}>
        {directory.loading && <SkeletonLine />}
        {directory.error && <p role="alert">{t(directory.error)}</p>}
        {data?.sources.length ? (
          <ul className="source-link-list">
            {data.sources.map((source) => (
              <li key={source.id}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {banglaDigits(source.title)}
                </a>
                <span>
                  {t("সর্বশেষ খোঁজা:")}{" "}
                  {source.last_checked_at
                    ? shortTime(source.last_checked_at)
                    : t("রেকর্ড নেই")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          !directory.loading && (
            <p>{t("এলাকার তালিকার উৎসের তথ্য পাওয়া যায়নি।")}</p>
          )
        )}
      </Card>
      <ElectricityFacts />
    </>
  );
}
export function Privacy() {
  const t = useTranslations();
  return (
    <>
      <PageBanner>
        <p className="eyebrow">{t("আপনার তথ্য")}</p>
        <PageHeading>{t("গোপনীয়তা ও নিরাপদ ব্যবহার")}</PageHeading>
        <p className="page-intro">
          {t(
            "কী প্রকাশ্যে দেখা যায় আর কী আপনার অ্যাকাউন্টের মধ্যে থাকে, তা পরিষ্কারভাবে জানুন।",
          )}
        </p>
      </PageBanner>
      <div className="reading">
        <Card title={t("কোন তথ্য রাখা হয়?")}>
          <p>
            {t(
              "অ্যাকাউন্টের নাম, ইমেইল, সুরক্ষিত পাসওয়ার্ড হ্যাশ, লগইন সেশন, সংরক্ষিত এলাকা, কাজের সময় ও আপনার জমা দেওয়া রিপোর্ট রাখা হয়। পাসওয়ার্ড পাঠযোগ্য আকারে সংরক্ষণ করা হয় না।",
            )}
          </p>
        </Card>
        <Card title={t("প্রকাশ্যে কী দেখা যায়?")}>
          <p>
            {t(
              "এলাকার সাম্প্রতিক রিপোর্টের ধরন ও পর্যবেক্ষণের সময় এবং কমিউনিটি হিসাব প্রকাশ্যে দেখা যেতে পারে। প্রকাশ্য এলাকার সারাংশে আপনার ইমেইল, ব্যবহারকারীর পরিচয় নম্বর, ব্যক্তিগত নোট, সংরক্ষিত কাজ বা ব্যক্তিগত ইতিহাস দেখানো হয় না।",
            )}
          </p>
        </Card>
        <Card title={t("অ্যাকাউন্ট ও কুকি")}>
          <p>
            {t(
              "সেশন বজায় রাখতে প্রয়োজনীয় সুরক্ষিত কুকি ব্যবহার হয়। লগআউট করলে বর্তমান সেশন বাতিল হয়। পাসওয়ার্ড রিসেট করলে বিদ্যমান সেশনগুলো বাতিল হয়। শেয়ার করা কম্পিউটারে কাজ শেষে লগআউট করুন।",
            )}
          </p>
        </Card>
        <Card title={t("রিপোর্টে যা লিখবেন না")}>
          <p>
            {t(
              "ফোন নম্বর, সম্পূর্ণ বাড়ির ঠিকানা, মিটার বা গ্রাহক নম্বর, পাসওয়ার্ড এবং অন্যের ব্যক্তিগত তথ্য লিখবেন না। রিপোর্টের জন্য ডিভাইসের নির্ভুল অবস্থান বা ছবি আপলোড চাওয়া হয় না।",
            )}
          </p>
        </Card>
        <Card title={t("সংরক্ষণ ও পরিচালনা")}>
          <p>
            {t(
              "নিজের সংরক্ষিত এলাকা ও কাজ অ্যাকাউন্ট থেকে মুছতে পারেন। রিপোর্টের ধারাবাহিকতা, পর্যালোচনা ও পরিবর্তনের ইতিহাস রেকর্ডে থাকে। স্বয়ংক্রিয় অ্যাকাউন্ট মুছে ফেলা বা সব তথ্য মুছে দেওয়ার সুবিধা বর্তমানে নেই।",
            )}
          </p>
        </Card>
      </div>
    </>
  );
}
