import { shortTime } from "../client";
import type { AreaStatus } from "../evidence-types";
import { useTranslations } from "../language";
import { formatNumber } from "../bangla";

export function AreaAtAGlance({
  snapshot,
  stale,
  communityFresh,
}: {
  snapshot: AreaStatus;
  stale: boolean;
  communityFresh: boolean;
}) {
  const t = useTranslations();
  const notice = snapshot.next_notice;
  const checked = snapshot.notice_source_status.last_successful_check_at;
  const latest = snapshot.community.latest_observed_at;
  const sourceState = snapshot.notice_source_status.state;
  return (
    <section className="area-at-a-glance" aria-labelledby="area-glance-heading">
      <h3 id="area-glance-heading">{t("এলাকার খবর এক নজরে")}</h3>
      {stale && <p role="status">{t("আগের তথ্য দেখানো হচ্ছে।")}</p>}
      <dl>
        <div>
          <dt>{t("পরের বিদ্যুৎ বন্ধের ঘোষণা")}</dt>
          <dd>
            {notice ? (
              <>
                <strong>{notice.title}</strong>
                <p>
                  {shortTime(notice.starts_at)} → {shortTime(notice.ends_at)}
                </p>
                <p>{t(notice.coverage_label)}</p>
                <a href={notice.source_url}>{t("মূল নোটিশ দেখুন")}</a>
              </>
            ) : (
              t("এই এলাকার পরের কোনো ঘোষণা পাওয়া যায়নি।")
            )}
          </dd>
        </div>
        <div>
          <dt>{t("এলাকার মানুষের শেষ রিপোর্ট")}</dt>
          <dd>
            {latest && communityFresh
              ? t(
                  "{0} জন খবর দিয়েছেন · শেষ রিপোর্ট {1}",
                  formatNumber(snapshot.community.unique_reporters),
                  shortTime(latest),
                )
              : t("সাম্প্রতিক রিপোর্ট পাওয়া যায়নি।")}
          </dd>
        </div>
        <div>
          <dt>{t("বিদ্যুৎ অফিসের নোটিশ শেষ দেখা")}</dt>
          <dd>
            {checked ? (
              <time dateTime={checked}>{shortTime(checked)}</time>
            ) : (
              t("এখনো যাচাই করা হয়নি।")
            )}
            {(sourceState === "fetch_failed" || sourceState === "stale") && (
              <p>
                {t(
                  sourceState === "fetch_failed"
                    ? "নতুন তথ্য আনতে সমস্যা হয়েছে।"
                    : "শেষ দেখা তথ্য পুরোনো।",
                )}
              </p>
            )}
          </dd>
        </div>
      </dl>
      <a href="#quick-report" className="btn btn-outline">
        {t("বিদ্যুৎ আছে কি না জানান")}
      </a>
    </section>
  );
}
