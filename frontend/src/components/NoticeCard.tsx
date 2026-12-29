"use client";

import { useLanguage, usePlaceLabel, useTranslations } from "../language";

import { useId, useState, type FormEvent } from "react";
import { LuMessageCircle } from "react-icons/lu";
import { api, shortTime } from "../client";
import type { Notice } from "../evidence-types";
import { LuCalendar, LuClock, LuMapPin } from "../icons";
import { useSession } from "../session";
import { buildNoticeCalendar } from "../notice-calendar";
import { NoticeProvenance } from "./NoticeEvidence";
import { Badge, Button, ButtonLink, Card, Field, Select, TextArea } from "./ui";

export function NoticeCard({
  notice,
  feedback = false,
  calendarEligible = false,
}: {
  notice: Notice;
  feedback?: boolean;
  calendarEligible?: boolean;
}) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const schedule = notice.schedule;
  const areaSummary = schedule
    ? schedule.coverage.length
      ? schedule.coverage.map((item) => placeLabel(item.name_bn)).join(" / ")
      : placeLabel(schedule.location_name)
    : "";
  const timeSummary = schedule
    ? `${shortTime(schedule.starts_at)} — ${shortTime(schedule.ends_at)}`
    : "";
  const waText = [
    schedule?.status === "cancelled"
      ? en
        ? "Cancelled schedule"
        : "বাতিল সময়সূচি"
      : "",
    `GridWatch BD — ${notice.title}`,
    areaSummary ? `${en ? "Area" : "এলাকা"}: ${areaSummary}` : "",
    timeSummary ? `${en ? "Time" : "সময়"}: ${timeSummary}` : "",
    notice.source_url || "https://gridwatch-bd.vercel.app/notices",
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <Card title={notice.title} className="notice-result-card">
      {schedule && (
        <>
          <div className="inline-actions">
            <Badge>{t(schedule.category_label)}</Badge>
            {schedule.status === "cancelled" && <Badge>{t("বাতিল")}</Badge>}
            {schedule.status !== "cancelled" && schedule.previous_starts_at && (
              <Badge>{t("সময় পরিবর্তিত")}</Badge>
            )}
          </div>
          <p>
            <LuMapPin aria-hidden="true" />{" "}
            {schedule.coverage.length
              ? schedule.coverage
                  .map((item) => placeLabel(item.name_bn))
                  .join(" / ")
              : placeLabel(schedule.location_name)}
          </p>
          {schedule.previous_starts_at && schedule.previous_ends_at && (
            <p>
              <LuClock aria-hidden="true" />
              {t(" আগে")}{" "}
              <del>
                {shortTime(schedule.previous_starts_at)} —{" "}
                {shortTime(schedule.previous_ends_at)}
              </del>
            </p>
          )}
          <p>
            <LuCalendar aria-hidden="true" />{" "}
            {schedule.previous_starts_at && t("এখন ")}
            {shortTime(schedule.starts_at)} — {shortTime(schedule.ends_at)}
          </p>
          {!!schedule.history?.length && (
            <details>
              <summary>
                {t("পরিবর্তনের ইতিহাস")} (
                {schedule.history.length.toLocaleString(locale)})
              </summary>
              <ul>
                {schedule.history.map((change, index) => (
                  <li key={`${change.changed_at}-${index}`}>
                    <LuClock aria-hidden="true" />{" "}
                    {t(
                      {
                        created: "প্রকাশিত হয়েছে",
                        rescheduled: "সময় পরিবর্তিত",
                        cancelled: "বাতিল",
                        extended: "সময় বাড়ানো হয়েছে",
                      }[change.change_type],
                    )}{" "}
                    · {shortTime(change.changed_at)}
                    {change.change_type === "cancelled" &&
                      change.previous_starts_at &&
                      !change.new_starts_at && (
                        <p>
                          {locale === "en" ? "Cancelled window" : "বাতিল সময়"}{" "}
                          ·{" "}
                          <del>
                            {shortTime(change.previous_starts_at)}
                            {change.previous_ends_at &&
                              " — " + shortTime(change.previous_ends_at)}
                          </del>
                        </p>
                      )}
                    {change.previous_starts_at && change.new_starts_at && (
                      <p>
                        {t("শুরুর সময়")} ·{" "}
                        <del>{shortTime(change.previous_starts_at)}</del> →{" "}
                        {shortTime(change.new_starts_at)}
                      </p>
                    )}
                    {change.previous_ends_at && change.new_ends_at && (
                      <p>
                        {t("শেষের সময়")} ·{" "}
                        <del>{shortTime(change.previous_ends_at)}</del> →{" "}
                        {shortTime(change.new_ends_at)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {notice.body && <p>{notice.body}</p>}
      <NoticeProvenance notice={notice} linkLabel={t("মূল নোটিশ খুলুন")} />
      <div className="inline-actions notice-card-share">
        <a
          className="verdict-whatsapp-link"
          href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
          target="_blank"
          rel="noreferrer"
        >
          <LuMessageCircle size={15} aria-hidden="true" />
          {en ? "Share on WhatsApp" : "হোয়াটসঅ্যাপে শেয়ার করুন"}
        </a>
      </div>
      {calendarEligible && <NoticeCalendar notice={notice} />}
      {feedback && <NoticeFeedback id={notice.id} />}
    </Card>
  );
}

function NoticeCalendar({ notice }: { notice: Notice }) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const hint = useId();
  const [lead, setLead] = useState<0 | 15 | 30>(0);
  const [failed, setFailed] = useState(false);
  if (!buildNoticeCalendar(notice, Date.now(), locale) && !failed) return null;

  function download() {
    const file = buildNoticeCalendar(notice, Date.now(), locale, lead);
    if (!file || !navigator.onLine) {
      setFailed(true);
      return;
    }
    let url: string | undefined;
    const link = document.createElement("a");
    try {
      url = URL.createObjectURL(
        new Blob([file.content], { type: "text/calendar;charset=utf-8" }),
      );
      link.href = url;
      link.download = file.filename;
      document.body.append(link);
      link.click();
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      link.remove();
      if (url) {
        const downloadUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
      }
    }
  }

  return (
    <div>
      <label className="gw-reminder">
        {en ? "Calendar reminder" : "ক্যালেন্ডার রিমাইন্ডার"}
        <select
          value={lead}
          onChange={(e) => setLead(Number(e.target.value) as 0 | 15 | 30)}
        >
          <option value="0">{en ? "Off" : "বন্ধ"}</option>
          {([15, 30] as const).map((m) => (
            <option
              key={m}
              value={m}
              disabled={!buildNoticeCalendar(notice, Date.now(), locale, m)}
            >
              {en
                ? m + " minutes before"
                : m.toLocaleString("bn") + " মিনিট আগে"}
            </option>
          ))}
        </select>
      </label>
      {lead > 0 && (
        <small>
          {en
            ? "Import the file into a calendar that supports alerts. If the reminder time has passed, choose a shorter interval."
            : "ফাইলটি অ্যালার্ট সমর্থিত ক্যালেন্ডারে যোগ করুন। সময় পেরিয়ে গেলে ছোট ব্যবধান বেছে নিন।"}
        </small>
      )}
      <Button
        className="btn-outline"
        type="button"
        aria-describedby={hint}
        onClick={download}
      >
        <LuCalendar aria-hidden="true" />
        {en ? "Download calendar file (.ics)" : "ক্যালেন্ডার ফাইল (.ics) নামান"}
      </Button>
      <p id={hint} className="hint">
        {en
          ? "Planned time only. This file does not update automatically."
          : "শুধু ঘোষিত সময়। ফাইলটি নিজে থেকে হালনাগাদ হবে না।"}
      </p>
      {failed && (
        <p role="alert" className="field-error">
          {en
            ? "Calendar download unavailable. Reconnect and reload the latest notice."
            : "ক্যালেন্ডার নামানো যায়নি। সংযোগ ফেরার পর সর্বশেষ নোটিশ লোড করুন।"}
        </p>
      )}
    </div>
  );
}

function NoticeFeedback({ id }: { id: string }) {
  const t = useTranslations();
  const { user } = useSession();
  const [show, setShow] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api(`/api/notices/${id}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          reason: values.get("reason"),
          note: values.get("note"),
        }),
      });
      setSent(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status">{t("ভুলের তথ্য জানানোর জন্য ধন্যবাদ।")}</p>;
  return (
    <>
      <Button
        className="btn-outline"
        type="button"
        aria-expanded={show}
        onClick={() => setShow(!show)}
      >
        {t("ভুল তথ্য জানান")}
      </Button>
      {show &&
        (user ? (
          <form className="form-stack" onSubmit={submit}>
            <Field label={t("সমস্যার ধরন")}>
              <Select name="reason" required defaultValue="">
                <option value="" disabled>
                  {t("ধরন বেছে নিন")}
                </option>
                <option value="time">{t("সময় ভুল")}</option>
                <option value="area">{t("এলাকা ভুল")}</option>
                <option value="source">{t("উৎস ভুল")}</option>
                <option value="other">{t("অন্য কিছু")}</option>
              </Select>
            </Field>
            <Field label={t("বিবরণ (ঐচ্ছিক)")}>
              <TextArea name="note" maxLength={300} />
            </Field>
            <p className="hint">
              {t("এটি GridWatch টিমের কাছে যাবে, বিদ্যুৎ অফিসে নয়।")}
            </p>
            {error && (
              <p className="field-error" role="alert">
                {t(error)}
              </p>
            )}
            <Button className="btn-primary" disabled={busy}>
              {t("পাঠান")}
            </Button>
          </form>
        ) : (
          <div>
            <p>{t("এটি GridWatch টিমের কাছে যাবে, বিদ্যুৎ অফিসে নয়।")}</p>
            <ButtonLink className="btn-primary" to="/login?next=%2Fnotices">
              {t("প্রবেশ করুন")}
            </ButtonLink>
          </div>
        ))}
    </>
  );
}
