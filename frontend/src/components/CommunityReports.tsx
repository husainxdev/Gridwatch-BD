import { usePlaceLabel, useTranslations } from "../language";
import { useState } from "react";
import { formatNumber } from "../bangla";
import { randomUuid, shortTime } from "../client";
import type {
  AreaStatus,
  CommunitySummary,
  Page,
  Report,
} from "../evidence-types";
import { LuUsers } from "../icons";
import { usePolling } from "../polling";
import { SkeletonLine } from "./Skeleton";
import { Button, Card } from "./ui";

export function CommunityReportBadge() {
  const t = useTranslations();
  return (
    <span className="community-report-badge">
      <LuUsers aria-hidden="true" />
      {t("ব্যবহারকারীর রিপোর্ট, সরকারি ঘোষণা নয়")}
    </span>
  );
}

export function ReportTimeAndArea({
  report,
}: {
  report: Pick<Report, "observed_at" | "age_minutes" | "location_name">;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  return (
    <span className="report-time-and-area">
      <time dateTime={report.observed_at} title={shortTime(report.observed_at)}>
        {!report.age_minutes
          ? t("১ মিনিটের কম আগে")
          : report.age_minutes < 60
            ? t("{0} মিনিট আগে", formatNumber(report.age_minutes))
            : shortTime(report.observed_at)}
      </time>
      {" · "}
      {placeLabel(report.location_name)}
    </span>
  );
}

export function CommunityConfidence({
  summary,
}: {
  summary: CommunitySummary;
}) {
  const t = useTranslations();
  return (
    <>
      <p>
        {t("গত ")}
        {formatNumber(summary.window_minutes)}
        {t(" মিনিটে")} {formatNumber(summary.without_power)}
        {t(" জন বিদ্যুৎ নেই এবং")} {formatNumber(summary.with_power)}
        {t(" জন বিদ্যুৎ আছে বলেছেন।")}
      </p>
      {summary.low_confidence && (
        <p className="community-confidence">
          {t(
            "আস্থা কম। অল্প রিপোর্ট থেকে পুরো এলাকার বিদ্যুৎ পরিস্থিতি বোঝা যায় না।",
          )}
        </p>
      )}
    </>
  );
}

function ReportList({ reports }: { reports: Report[] }) {
  const t = useTranslations();
  return (
    <ul className="home-report-list">
      {reports.map((report) => (
        <li key={report.id}>
          <strong>
            {t(report.kind_label)}
            {report.is_demo && t(" · নমুনা")}
          </strong>
          <ReportTimeAndArea report={report} />
        </li>
      ))}
    </ul>
  );
}

export function CommunityReportHistory({ snapshot }: { snapshot: AreaStatus }) {
  const t = useTranslations();
  const [page, setPage] = useState(1);
  const older = usePolling<Page<Report>>(
    page > 1
      ? `/api/reports?location_id=${encodeURIComponent(snapshot.area.id)}&period=older&page=${page}&page_size=5`
      : null,
    "public",
  );
  const reports =
    page === 1 ? snapshot.older_reports : (older.data?.items ?? []);
  const total =
    page === 1
      ? snapshot.older_reports_total
      : (older.data?.total ?? snapshot.older_reports_total);
  return (
    <Card title={t("কমিউনিটির রিপোর্ট")} className="community-report-history">
      <CommunityReportBadge />
      <h3>{t("বর্তমান অবস্থার রিপোর্ট")}</h3>
      {snapshot.recent_reports.length ? (
        <ReportList reports={snapshot.recent_reports} />
      ) : (
        <p>{t("এই সময়সীমায় কোনো গৃহীত রিপোর্ট নেই।")}</p>
      )}
      <h3>{t("পুরোনো রিপোর্ট")}</h3>
      {older.error && (
        <p role="status">
          {t("পুরোনো রিপোর্ট আনতে সমস্যা হয়েছে।")}{" "}
          <Button type="button" onClick={() => void older.refresh()}>
            {t("আবার চেষ্টা করুন")}
          </Button>
        </p>
      )}
      {older.loading ? (
        <div aria-busy="true" aria-label={t("পুরোনো রিপোর্ট লোড হচ্ছে")}>
          <SkeletonLine />
        </div>
      ) : reports.length ? (
        <ReportList reports={reports} />
      ) : (
        !older.error && <p>{t("এই তালিকায় পুরোনো রিপোর্ট নেই।")}</p>
      )}
      {(total > 5 || page > 1) && (
        <nav className="pager" aria-label={t("পুরোনো রিপোর্টের পৃষ্ঠা")}>
          <Button
            type="button"
            disabled={page === 1 || older.loading}
            onClick={() => setPage(page - 1)}
          >
            {t("আগের রিপোর্ট")}
          </Button>
          <span>
            {t("পৃষ্ঠা ")}
            {formatNumber(page)}
          </span>
          <Button
            type="button"
            disabled={page * 5 >= total || older.loading}
            onClick={() => setPage(page + 1)}
          >
            {t("পরের রিপোর্ট")}
          </Button>
        </nav>
      )}
    </Card>
  );
}

export function reportBrowserId() {
  try {
    const key = "gridwatch-report-browser";
    const saved = localStorage.getItem(key);
    if (saved && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(saved))
      return saved;
    const id = randomUuid();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return undefined;
  }
}
