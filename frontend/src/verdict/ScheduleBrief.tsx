import { LuArrowRight, LuCalendarDays, LuExternalLink } from "react-icons/lu";
import { SkeletonLine } from "../components/Skeleton";
import { Link } from "../navigation";
import { dhakaDays, noticeQuery } from "../notice-filters";
import { useLabels } from "./Controls";
import { bst, type summarizeSchedule } from "./status-summary";

function NoticeSource({
  url,
  external = false,
}: {
  url: string;
  external?: boolean;
}) {
  const { l } = useLabels();
  if (!/^https?:\/\//i.test(url)) return null;
  return (
    <a
      className="schedule-source"
      href={url}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
    >
      {l("মূল নোটিশ", external ? "Original notice" : "Official source")}
      {external && <LuExternalLink size={15} aria-hidden />}
    </a>
  );
}

type Props = {
  summary: ReturnType<typeof summarizeSchedule>;
  areaId?: string;
  preview: boolean;
  loading: boolean;
  now: number;
  noticePath: string;
};

export function ScheduleBrief({
  summary,
  areaId,
  preview,
  loading,
  now,
  noticePath,
}: Props) {
  const { l, en } = useLabels();
  const { notice, state, checkedAt } = summary;
  const upcoming = state === "upcoming";
  const dashboard = !!areaId && !preview;
  const checked = bst(checkedAt, en);
  return (
    <aside
      className="schedule-brief"
      data-planned-notice={notice ? "true" : undefined}
      aria-labelledby="schedule-title"
    >
      <h2 id="schedule-title">
        <LuCalendarDays aria-hidden size={22} />
        {l("ঘোষিত সময়সূচি", "Announced schedule")}
      </h2>
      {dashboard && areaId && (
        <div className="local-days">
          {dhakaDays(now).map((date, i) => (
            <Link
              key={date}
              to={"/notices?" + noticeQuery(areaId, date, "", "", "")}
            >
              {i ? l("আগামীকাল", "Tomorrow") : l("আজ", "Today")}
            </Link>
          ))}
        </div>
      )}
      {loading && dashboard && (
        <div className="home-skeleton">
          <SkeletonLine />
          <SkeletonLine width="medium" />
        </div>
      )}
      {upcoming && notice ? (
        <>
          <strong>{notice.title}</strong>
          <p>
            <time dateTime={notice.starts_at}>{bst(notice.starts_at, en)}</time>{" "}
            –{" "}
            <time dateTime={notice.ends_at}>
              {bst(notice.ends_at, en)}
            </time>{" "}
          </p>
          <p>
            {en
              ? "Check the original notice for the exact area covered."
              : notice.coverage_label}
          </p>
          <NoticeSource url={notice.source_url} external />
        </>
      ) : (
        <p>
          {loading && areaId
            ? l("সময়সূচি খোঁজা হচ্ছে…", "Checking schedules…")
            : !areaId
              ? l(
                  "স্থানীয় রিপোর্ট ও ঘোষিত সময়সূচি একসঙ্গে দেখতে এলাকা বাছুন।",
                  "Choose an area to see local reports and announced schedules together.",
                )
              : state === "unconfirmed"
                ? l(
                    "এই এলাকার আসন্ন সময়সূচি নিশ্চিত করা যায়নি।",
                    "Upcoming schedules for this area are unconfirmed.",
                  )
                : l(
                    "এই এলাকার জন্য আসন্ন কোনো ঘোষণা পাওয়া যায়নি।",
                    "No upcoming announcement found for this area.",
                  )}
        </p>
      )}
      {!preview && !areaId && (
        <button
          type="button"
          className="dashboard-start"
          onClick={() => document.getElementById("area-search")?.focus()}
        >
          {l(
            "ড্যাশবোর্ডের জন্য এলাকা খুঁজুন",
            "Find an area for your dashboard",
          )}
          <LuArrowRight aria-hidden size={17} />
        </button>
      )}
      {notice && !upcoming && (
        <div className="previous-notice">
          <small>{l("নোটিশের রেকর্ড", "Notice on file")}</small>
          <strong>{notice.title}</strong>
          {"status_label" in notice &&
            typeof notice.status_label === "string" && (
              <p>{notice.status_label}</p>
            )}
          <p>
            {bst(notice.starts_at, en)} – {bst(notice.ends_at, en)} ·{" "}
            {notice.coverage_label}
          </p>
          <NoticeSource url={notice.source_url} />
        </div>
      )}
      {checked && (
        <small>
          {l("উৎস যাচাই", "Source checked")} · {checked}
        </small>
      )}
      <small>
        {l(
          "ঘোষিত সময় বর্তমান বিদ্যুৎ পরিস্থিতি নিশ্চিত করে না।",
          "A planned schedule does not confirm live power status.",
        )}
      </small>
      {(upcoming || dashboard) && (
        <Link className="schedule-action" to={noticePath}>
          {l("সব নোটিশ দেখুন", "Browse notices")}
          <LuArrowRight aria-hidden size={18} />
        </Link>
      )}
    </aside>
  );
}
