import { formatNumber } from "../bangla";
import { shortTime } from "../client";
import type { AreaStatus } from "../evidence-types";
import { usePlaceLabel, useTranslations } from "../language";
import { LiveAreaStatus } from "./LiveAreaStatus";

export function AreaAtAGlance({
  verifiedAreas,
  snapshot,
  stale,
  communityFresh,
}: {
  verifiedAreas?: number | null;
  snapshot: AreaStatus;
  stale: boolean;
  communityFresh: boolean;
}) {
  const t = useTranslations();
  const place = usePlaceLabel();
  const notice = snapshot.next_notice;
  const checked = snapshot.notice_source_status.last_successful_check_at;
  const sourceState = snapshot.notice_source_status.state;
  return (
    <section className="area-at-a-glance" aria-labelledby="area-glance-heading">
      <h3 id="area-glance-heading">{t("এলাকার খবর এক নজরে")}</h3>
      {snapshot.retrieved_at && (
        <p className="hint area-glance-updated">
          {t("সর্বশেষ হালনাগাদ:")}{" "}
          <time dateTime={snapshot.retrieved_at}>
            {shortTime(snapshot.retrieved_at)}
          </time>
        </p>
      )}
      {stale && <p role="status">{t("আগের তথ্য দেখানো হচ্ছে।")}</p>}
      <div className="area-pair">
        <dl className="resident-summary">
          <dt>{t("এলাকার মানুষের শেষ রিপোর্ট")}</dt>
          <dd className="summary-place">
            {place(snapshot.area.name_bn, snapshot.area.name_en)}
          </dd>
          <dd>
            <LiveAreaStatus
              summary={snapshot.community}
              fresh={communityFresh}
              areaStatus={snapshot.area_status}
              isStale={stale || Boolean(snapshot.is_stale)}
              compact
            />
            {communityFresh && snapshot.community.unique_reporters > 0 && (
              <div className="observation-counts">
                <span>
                  {t("বিদ্যুৎ আছে")}
                  <strong>{formatNumber(snapshot.community.with_power)}</strong>
                </span>
                <span>
                  {t("বিদ্যুৎ নেই")}
                  <strong>
                    {formatNumber(snapshot.community.without_power)}
                  </strong>
                </span>
              </div>
            )}
          </dd>
        </dl>
        <div className="office-summary">
          <dl>
            <dt>
              {t("পরের বিদ্যুৎ বন্ধের ঘোষণা")}
              <span className="scheduled-label">{t("ঘোষিত সূচি")}</span>
            </dt>
            <dd>
              {notice ? (
                <>
                  <strong>{notice.title}</strong>
                  <a
                    className="btn btn-outline notice-origin"
                    href={notice.source_url}
                  >
                    {t("মূল নোটিশ দেখুন")}
                  </a>
                  <p>
                    {shortTime(notice.scheduled_start_at ?? notice.starts_at)} →{" "}
                    {shortTime(notice.scheduled_end_at ?? notice.ends_at)}
                  </p>
                  <p>{t(notice.coverage_label)}</p>
                </>
              ) : (
                t("এই এলাকার পরের কোনো ঘোষণা পাওয়া যায়নি।")
              )}
            </dd>
          </dl>
          <div className="office-details">
            <dl>
              <dt>{t("বিদ্যুৎ অফিসের নোটিশ শেষ দেখা")}</dt>
              <dd>
                {checked ? (
                  <time dateTime={checked}>{shortTime(checked)}</time>
                ) : (
                  t("এখনো যাচাই করা হয়নি।")
                )}
                {(sourceState === "fetch_failed" ||
                  sourceState === "stale") && (
                  <p>
                    {t(
                      sourceState === "fetch_failed"
                        ? "নতুন তথ্য আনতে সমস্যা হয়েছে।"
                        : "শেষ দেখা তথ্য পুরোনো।",
                    )}
                  </p>
                )}
              </dd>
            </dl>
            {verifiedAreas != null && verifiedAreas > 0 && (
              <dl>
                <dt>{t("সাইটে যাচাই করা এলাকা")}</dt>
                <dd>{t("{0}টি", formatNumber(verifiedAreas))}</dd>
              </dl>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
