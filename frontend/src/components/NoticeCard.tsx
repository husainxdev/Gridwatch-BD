"use client";

import { useLanguage, usePlaceLabel, useTranslations } from "../language";

import { useState, type FormEvent } from "react";
import { api, shortTime } from "../client";
import type { Notice } from "../evidence-types";
import { LuCalendar, LuClock, LuMapPin } from "../icons";
import { useSession } from "../session";
import { NoticeProvenance } from "./NoticeEvidence";
import { Badge, Button, ButtonLink, Card, Field, Select, TextArea } from "./ui";

export function NoticeCard({
  notice,
  feedback = false,
}: {
  notice: Notice;
  feedback?: boolean;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const schedule = notice.schedule;
  const english = useLanguage().locale === "en";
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
          <aside
            style={{
              borderInlineStart: "4px solid #d99720",
              padding: "8px 12px",
              background: "rgba(230,160,25,.12)",
            }}
          >
            {english
              ? "Treat lines as live. Supply can resume before the announced end time."
              : "লাইন চালু ধরে নিরাপদ দূরত্বে থাকুন। ঘোষিত সময়ের আগেও বিদ্যুৎ ফিরতে পারে।"}
          </aside>
          {!schedule.history?.length && (
            <p>
              {english
                ? "Revision history unavailable."
                : "সংশোধনের রেকর্ড পাওয়া যায়নি।"}
            </p>
          )}
          {!!schedule.history?.length && (
            <details>
              <summary>{t("পরিবর্তনের ইতিহাস")}</summary>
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
      {feedback && <NoticeFeedback id={notice.id} />}
    </Card>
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
