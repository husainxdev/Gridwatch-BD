import { useState } from "react";
import { LuArrowUpRight, LuClock } from "react-icons/lu";
import { shortTime } from "../client";
import type { AreaStatus } from "../evidence-types";
import archive from "../sylhet-office-notices.json";
import { useLabels } from "./Controls";
import styles from "./OfficeStats.module.css";

const offices = archive.offices;
const complete = offices.filter((o) => o.available && o.complete);
const withEntries = complete.filter((o) => o.items.length > 0);
const total = complete.reduce((sum, o) => sum + o.items.length, 0);
const maximum = Math.max(1, ...complete.map((o) => o.items.length));

export function OfficeStats({
  data,
  now,
  failed,
  onRetry,
}: {
  data: AreaStatus | null;
  now: number;
  failed: boolean;
  onRetry: () => void;
}) {
  const { l, num, en } = useLabels();
  const [selected, setSelected] = useState<string | null>(null);
  const office = offices.find((o) => o.id === selected);
  const issue = data?.notice_source_status.state;
  const next = data?.next_notice;
  const checked = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(archive.checkedAt));
  function label(id: string) {
    if (id === "pdb") return l("জেলা", "District");
    return (
      (id.startsWith("pbs") ? l("পবিস ", "PBS ") : l("বিভাগ ", "Div ")) +
      num(Number(id.slice(3)))
    );
  }
  return (
    <section
      id="schedule-panel"
      className={"panel sylhet-schedule-column " + styles.stats}
    >
      <div className={styles.header}>
        <h2 className="panel-title">
          {l("সিলেটের বিদ্যুৎ অফিসের নোটিশ", "Sylhet utility notice boards")}
        </h2>
        <small>
          <LuClock aria-hidden />
          {l("শেষ যাচাই", "Checked")} · {checked}
        </small>
      </div>
      <div className={styles.content}>
        <div className={styles.metrics}>
          <div>
            <strong>
              {complete.length
                ? num(withEntries.length) + "/" + num(complete.length)
                : l("তথ্য নেই", "Unknown")}
            </strong>
            {l("যাচাই করা দপ্তরে নোটিশ মিলেছে", "Checked offices with entries")}
          </div>
          <div>
            <strong>
              {complete.length ? num(total) : l("তথ্য নেই", "Unknown")}
            </strong>
            {l("সংগৃহীত নোটিশ", "Archived notices")}
          </div>
        </div>
        <div>
          <div className={styles.chart}>
            {offices.map((o) => {
              const valid = o.available && o.complete;
              const count = o.items.length;
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={selected === o.id}
                  aria-label={
                    label(o.id) +
                    " · " +
                    (valid ? num(count) : l("তথ্য নেই", "Unknown"))
                  }
                  onClick={() => setSelected(selected === o.id ? null : o.id)}
                >
                  <b>{valid ? num(count) : "—"}</b>
                  <span
                    style={{
                      height: valid && count ? (count / maximum) * 58 : 3,
                      opacity: valid && count ? 1 : 0.3,
                    }}
                  />
                  <span className={styles.label}>{label(o.id)}</span>
                </button>
              );
            })}
          </div>
          <div className={styles.caption} aria-live="polite">
            {office ? (
              <a
                href={office.archive}
                target="_blank"
                rel="noopener noreferrer"
              >
                {label(office.id)} ·{" "}
                {l("মূল নোটিশ বোর্ড খুলুন", "Open official board")} ↗
              </a>
            ) : (
              l(
                "দপ্তরের মূল বোর্ড দেখতে বার বাছুন।",
                "Select a bar to open the office board.",
              )
            )}
          </div>
        </div>
      </div>
      <div className={styles.bottom}>
        <p>
          {l(
            "আর্কাইভে সব ধরনের বিজ্ঞপ্তি আছে। নোটিশের সংখ্যা দিয়ে বিদ্যুৎ বিভ্রাটের সংখ্যা জানা যায় না।",
            "The archive includes all notice types. Outage counts cannot be inferred.",
          )}
        </p>
        <a href="/notices#sylhet-offices">
          {l("সব দপ্তর দেখুন", "View all offices")}{" "}
          <LuArrowUpRight aria-hidden />
        </a>
      </div>
      {failed || issue === "fetch_failed" ? (
        <div className="power-notice-error">
          <strong>{l("নোটিশ আনা যায়নি", "Could not load notices")}</strong>{" "}
          {l(
            "বিদ্যুৎ অফিসের তথ্য এই মুহূর্তে যাচাই করা যাচ্ছে না।",
            "The utility source could not be checked right now.",
          )}{" "}
          <button type="button" onClick={onRetry}>
            {l("আবার চেষ্টা করুন", "Retry")}
          </button>
        </div>
      ) : (
        data &&
        next &&
        Date.parse(next.ends_at) > now && (
          <a href={"/notices?location_id=" + data.area.id}>
            {issue === "stale" && l("পুরোনো তথ্য · ", "Out of date · ")}
            {data.instance_mode === "demo" && l("নমুনা · ", "Demo · ")}
            {next.title} · {shortTime(next.starts_at)} –{" "}
            {shortTime(next.ends_at)}
          </a>
        )
      )}
    </section>
  );
}
