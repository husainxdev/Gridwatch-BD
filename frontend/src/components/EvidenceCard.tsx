import { useTranslations } from "../language";
import type { ReactNode } from "react";
import { shortTime } from "../client";
import { Card, ExternalLinkIcon } from "./ui";
export function EvidenceCard({
  title,
  type,
  publisher,
  source,
  verification,
  observedAt,
  updatedAt,
  updateLabel = "GridWatch রেকর্ডের সর্বশেষ পরিবর্তন",
  scope,
  stale,
  children,
}: {
  title: string;
  type: string;
  publisher: string;
  source?: string | null;
  verification?: string;
  observedAt?: string | null;
  updatedAt?: string | null;
  updateLabel?: string;
  scope: string;
  stale?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations();
  const demo = process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true";
  return (
    <Card title={title} className={`evidence-card ${stale ? "outdated" : ""}`}>
      <p className="eyebrow">
        {demo ? t("কাল্পনিক অনুশীলন · ") : ""}
        {type}
      </p>
      {demo && (
        <p className="hint">
          {t("এই উৎস ও যাচাইয়ের অবস্থা অনুশীলনের অংশ; সরকারি যাচাই নয়।")}
        </p>
      )}
      <p className="hint">
        {t("সূত্র:")}{" "}
        {source ? (
          <a href={source} target="_blank" rel="noreferrer">
            {publisher}
            {t(" · মূল উৎস ")}
            <ExternalLinkIcon />
          </a>
        ) : (
          publisher
        )}
      </p>
      {stale && (
        <p className="freshness-warning" role="status">
          {t("তথ্য হালনাগাদ হয়নি — আগের তথ্য দেখানো হচ্ছে।")}
        </p>
      )}
      {children}
      <details className="evidence-details">
        <summary>{t("উৎস, সময় ও সীমাবদ্ধতা দেখুন")}</summary>
        <dl className="evidence-facts">
          <div>
            <dt>{t("উৎস / প্রকাশক")}</dt>
            <dd>
              {source ? (
                <a href={source} target="_blank" rel="noreferrer">
                  {publisher}
                  {t(" · মূল উৎস ")}
                  <ExternalLinkIcon />
                </a>
              ) : (
                publisher
              )}
            </dd>
          </div>
          {verification && (
            <div>
              <dt>{t("GridWatch যাচাই")}</dt>
              <dd>{t(verification)}</dd>
            </div>
          )}
          <div>
            <dt>{t("প্রকাশ / পর্যবেক্ষণের সময়")}</dt>
            <dd>{observedAt ? shortTime(observedAt) : t("সময় দেওয়া নেই")}</dd>
          </div>
          <div>
            <dt>{t(updateLabel)}</dt>
            <dd>
              {updatedAt
                ? shortTime(updatedAt)
                : t("আলাদা পরিবর্তনের সময় নেই")}
            </dd>
          </div>
          {source && (
            <div>
              <dt>{t("মূল উৎসের আলাদা হালনাগাদের সময়")}</dt>
              <dd>{t("কর্তৃপক্ষের আলাদা হালনাগাদের সময় পাওয়া যায়নি।")}</dd>
            </div>
          )}
          <div>
            <dt>{t("আওতা ও সীমাবদ্ধতা")}</dt>
            <dd>{scope}</dd>
          </div>
        </dl>
      </details>
    </Card>
  );
}
