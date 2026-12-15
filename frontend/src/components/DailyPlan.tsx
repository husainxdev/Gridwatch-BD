import { useTranslations } from "../language";
import { useState, type CSSProperties } from "react";
import { displayDigits, formatNumber } from "../bangla";
import { shortTime } from "../client";
import type {
  DailyPlan,
  DailyPlanEntry,
  NoticeSourceStatus,
  PlanWindow,
} from "../evidence-types";
import { LuCalendar, LuClock, LuPlus, LuZap } from "../icons";
import { NoticeSourcePanel } from "./NoticeEvidence";
import { SkeletonLine, SkeletonMessage } from "./Skeleton";
import {
  Badge,
  ButtonLink,
  ExternalLinkIcon,
  SectionHeading,
  Surface,
} from "./ui";

const bangladeshClock = new Intl.DateTimeFormat("bn-BD", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
});
const clashLabels = {
  conflict: "সংঘাত",
  uncertain: "আওতা অনিশ্চিত",
  clear: "ঘোষিত সূচিতে সংঘাত নেই",
  unknown: "ঘোষণা থেকে মিল নিশ্চিত নয়",
};
const dayMinutes = 24 * 60;
const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24];

function ClockRange({
  window,
  dayEnd,
}: {
  window: PlanWindow;
  dayEnd: string;
}) {
  const t = useTranslations();
  return (
    <span className="plan-time">
      <time dateTime={window.starts_at}>
        {displayDigits(bangladeshClock.format(new Date(window.starts_at)))}
      </time>
      {" – "}
      <time dateTime={window.ends_at}>
        {window.ends_at === dayEnd
          ? displayDigits(t("২৪:০০"))
          : displayDigits(bangladeshClock.format(new Date(window.ends_at)))}
      </time>
    </span>
  );
}

export function TodayStatus({
  plan,
  source,
  failed,
  loading,
}: {
  plan?: DailyPlan;
  source?: NoticeSourceStatus;
  failed: boolean;
  loading: boolean;
}) {
  const t = useTranslations();
  const upcoming = plan?.upcoming;
  return (
    <div className="today-status">
      {loading ? (
        <div className="today-status-placeholder" aria-hidden="true">
          <SkeletonLine width="medium" />
          <SkeletonLine />
          <SkeletonLine width="short" />
        </div>
      ) : (
        <NoticeSourcePanel source={source} failed={failed} />
      )}
      <Surface className="today-upcoming">
        <SectionHeading>
          <LuZap aria-hidden="true" />
          {t(" পরবর্তী ঘোষিত বিদ্যুৎ-বিরতি")}
        </SectionHeading>
        {loading ? (
          <div className="skeleton-stack" aria-hidden="true">
            <SkeletonLine width="medium" />
            <SkeletonLine />
          </div>
        ) : upcoming ? (
          <>
            <p>
              <strong>{upcoming.title}</strong>
              {upcoming.is_demo && <Badge>{t("নমুনা")}</Badge>}
            </p>
            <p>
              {shortTime(upcoming.starts_at)} – {shortTime(upcoming.ends_at)}
            </p>
            <a
              href={upcoming.source_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {upcoming.source_name}
              {t(" · মূল উৎস ")}
              <ExternalLinkIcon />
            </a>
            {(failed ||
              source?.state === "stale" ||
              source?.state === "fetch_failed") && (
              <p className="fine-print">
                {t("আগে সংরক্ষিত ঘোষণা। সর্বশেষ অবস্থার জন্য মূল উৎস দেখুন।")}
              </p>
            )}
          </>
        ) : (
          <p>
            {plan
              ? t("এই এলাকার পরবর্তী যাচাইকৃত ঘোষণা সংরক্ষিত নেই।")
              : t("ঘোষণার তথ্য পাওয়া যায়নি।")}
          </p>
        )}
        {!loading && (
          <p className="fine-print">
            {t("এলাকার বর্তমান বিদ্যুৎ পরিস্থিতি নিশ্চিত নয়।")}
          </p>
        )}
      </Surface>
    </div>
  );
}

function EntryLabel({
  entry,
  dayEnd,
  detailed = false,
}: {
  entry: DailyPlanEntry;
  dayEnd: string;
  detailed?: boolean;
}) {
  const t = useTranslations();
  return (
    <>
      <ClockRange window={entry} dayEnd={dayEnd} />
      <strong>
        {detailed && (entry.kind === "task" ? t("কাজ: ") : t("ঘোষিত বিরতি: "))}
        {entry.title}
      </strong>
      {entry.clash_status && (detailed || entry.clash_status !== "clear") && (
        <span className="plan-entry-badge">
          {t(clashLabels[entry.clash_status])}
        </span>
      )}
      {entry.is_demo && <span className="plan-entry-badge">{t("নমুনা")}</span>}
    </>
  );
}

function entryClass(entry: DailyPlanEntry) {
  return `plan-entry plan-${entry.kind}${entry.clash_status === "conflict" ? " plan-entry-conflict" : ""}`;
}

function PlanLane({
  entries,
  kind,
  dayEnd,
  selected,
  onSelect,
}: {
  entries: DailyPlanEntry[];
  kind: DailyPlanEntry["kind"];
  dayEnd: string;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations();
  const height =
    8 + 76 * (1 + Math.max(0, ...entries.map((entry) => entry.lane)));
  const label = kind === "outage" ? t("ঘোষিত বিরতি") : t("আমার কাজ");
  return (
    <div className="plan-lane">
      <h3>{label}</h3>
      <ol
        aria-label={label}
        className="plan-lane-track"
        style={{ minBlockSize: height }}
      >
        {entries.map((entry) => {
          const position: CSSProperties = {
            insetInlineStart: `${(entry.offset_minutes / dayMinutes) * 100}%`,
            inlineSize: `${(entry.duration_minutes / dayMinutes) * 100}%`,
            insetBlockStart: `${entry.lane * 76 + 4}px`,
          };
          return (
            <li key={entry.id} style={position}>
              <button
                type="button"
                className={entryClass(entry)}
                aria-pressed={selected === entry.id}
                title={entry.title}
                onClick={() => onSelect(entry.id)}
              >
                <EntryLabel entry={entry} dayEnd={dayEnd} />
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function Agenda({ plan }: { plan: DailyPlan }) {
  const t = useTranslations();
  return (
    <ul className="day-agenda" aria-label={t("আজকের কাজ ও নোটিশ")}>
      {plan.entries.slice(0, 3).map((entry) => (
        <li key={entry.id}>
          <strong>
            <ClockRange window={entry} dayEnd={plan.day_end} /> · {entry.title}{" "}
            {entry.is_demo && t("নমুনা")}
          </strong>
          <span
            data-tone={
              entry.clash_status === "conflict" || entry.kind === "outage"
                ? "amber"
                : entry.clash_status === "clear"
                  ? "green"
                  : "neutral"
            }
          >
            {entry.alternative && plan.suggestions_available ? (
              <>
                {t("বিকল্প সময়")} ·{" "}
                <ClockRange window={entry.alternative} dayEnd={plan.day_end} />
              </>
            ) : entry.clash_status ? (
              t(clashLabels[entry.clash_status])
            ) : (
              t("ঘোষিত বিরতি")
            )}
          </span>
        </li>
      ))}
      {!plan.entries.length && (
        <li>
          <strong>{t("আজকের কাজের তালিকা খালি")}</strong>
          <ButtonLink className="btn-outline" to="/activities#task-form">
            {t("কাজ যোগ করুন")}
          </ButtonLink>
        </li>
      )}
    </ul>
  );
}
export function TodayPlan({
  plan,
  loading,
  failed,
  draft = false,
}: {
  plan?: DailyPlan;
  loading: boolean;
  failed: boolean;
  draft?: boolean;
}) {
  const t = useTranslations();
  const outages =
    plan?.entries.filter((entry) => entry.kind === "outage") ?? [];
  const tasks = plan?.entries.filter((entry) => entry.kind === "task") ?? [];
  const clashes = tasks.filter((entry) => entry.clash_status === "conflict");
  const [selected, setSelected] = useState("");
  const detail = plan?.entries.find((entry) => entry.id === selected);
  return (
    <Surface className="today-plan" aria-labelledby="today-plan-title">
      <div className="today-plan-heading">
        <div>
          <SectionHeading id="today-plan-title">
            <LuCalendar aria-hidden="true" />{" "}
            {draft ? t("বাছাই করা দিনের সময়রেখা") : t("আজকের পরিকল্পনা")}
          </SectionHeading>
          {plan && (
            <p>
              <time dateTime={plan.day_start}>
                {shortTime(plan.day_start).slice(0, 10)}
              </time>{" "}
              {t("· বাংলাদেশ সময়")}
            </p>
          )}
        </div>
        {!draft && (
          <ButtonLink to="/activities#task-form" className="btn-primary">
            <LuPlus aria-hidden="true" />
            {t(" কাজ যোগ করুন")}
          </ButtonLink>
        )}
      </div>
      {loading ? (
        <div className="today-plan-skeleton" aria-busy="true">
          <SkeletonMessage>{t("আজকের পরিকল্পনা লোড হচ্ছে…")}</SkeletonMessage>
          <SkeletonLine width="short" />
          <div>
            <SkeletonLine width="medium" />
          </div>
          <div>
            <SkeletonLine />
          </div>
        </div>
      ) : plan ? (
        <>
          <div
            className="plan-desktop"
            tabIndex={0}
            role="region"
            aria-label={
              draft ? t("বাছাই করা দিনের সময়রেখা") : t("আজকের সময়রেখা")
            }
          >
            <div className="plan-chart">
              <div className="plan-axis" aria-hidden="true">
                {ticks.map((hour) => (
                  <span
                    key={hour}
                    style={{ insetInlineStart: `${(hour / 24) * 100}%` }}
                  >
                    {formatNumber(hour)}
                    {t(":০০")}
                  </span>
                ))}
              </div>
              <PlanLane
                entries={outages}
                kind="outage"
                dayEnd={plan.day_end}
                selected={selected}
                onSelect={setSelected}
              />
              <PlanLane
                entries={tasks}
                kind="task"
                dayEnd={plan.day_end}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
          </div>
          {detail && (
            <div className="plan-selected-detail" role="status">
              <EntryLabel entry={detail} dayEnd={plan.day_end} detailed />
              {detail.source_url && (
                <a
                  href={detail.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("মূল উৎস ")}
                  <ExternalLinkIcon />
                </a>
              )}
            </div>
          )}
          {!!plan.entries.length && (
            <ol
              className="plan-mobile"
              aria-label={t("সময়ের ক্রমে আজকের পরিকল্পনা")}
            >
              {plan.entries.map((entry) => (
                <li key={entry.id} className={entryClass(entry)}>
                  <EntryLabel entry={entry} dayEnd={plan.day_end} detailed />
                </li>
              ))}
            </ol>
          )}
          <div className="plan-empty-actions">
            {!outages.length && (
              <p>
                {t(
                  "আজকের জন্য এই এলাকায় নিশ্চিত বিদ্যুৎ-বিরতির ঘোষণা সংরক্ষিত নেই।",
                )}{" "}
                <ButtonLink to="/notices" className="btn-outline">
                  {t("নোটিশ দেখুন")}
                </ButtonLink>
              </p>
            )}
            {!tasks.length && (
              <p>{t("আজ এই এলাকায় কোনো কাজ যোগ করা হয়নি।")}</p>
            )}
          </div>
          {!!clashes.length && (
            <div className="plan-alternatives">
              <h3>
                <LuClock aria-hidden="true" />
                {t(" বিকল্প সময়")}
              </h3>
              <ul>
                {clashes.map((task) => (
                  <li key={task.id}>
                    <strong>
                      {task.title}
                      {task.is_demo && t(" · নমুনা")}
                    </strong>
                    <p>
                      {failed || !plan.suggestions_available ? (
                        t("উৎসের তথ্য দিয়ে বিকল্প সময় নিশ্চিত করা যাচ্ছে না।")
                      ) : task.alternative ? (
                        <>
                          {t("প্রকাশিত সূচি অনুযায়ী")}{" "}
                          <ClockRange
                            window={task.alternative}
                            dayEnd={plan.day_end}
                          />{" "}
                          {t("সময়ে কোনো নোটিশ নেই।")}
                        </>
                      ) : (
                        t(
                          "আজ একই দৈর্ঘ্যের আর কোনো উপযুক্ত সময় পাওয়া যায়নি।",
                        )
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="fine-print">
                {t(
                  "ঘোষণার সঙ্গে সময় মেলানো হয়েছে। বিদ্যুৎ থাকার নিশ্চয়তা নেই।",
                )}
              </p>
            </div>
          )}
        </>
      ) : (
        <p>{t("আজকের পরিকল্পনা দেখাতে পারছি না। ড্যাশবোর্ড হালনাগাদ করুন।")}</p>
      )}
      <p className="plan-stability fine-print">
        {t(
          "বিদ্যুৎ স্থিতিশীলতার হিসাবের জন্য পর্যাপ্ত তথ্য নেই। অন্তত ৩০ দিনের যাচাইকৃত সরবরাহ তথ্য দরকার।",
        )}
      </p>
    </Surface>
  );
}
