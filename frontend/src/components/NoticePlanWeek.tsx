"use client";

import { useLanguage } from "../language";
import { usePolling } from "../polling";
import { Button, Card } from "./ui";

type PlannedWeek = {
  retrieved_at: string;
  limited: boolean;
  days: { date: string; announced_minutes: number | null }[];
};

export function NoticePlanWeek({
  area,
  selectedDay,
  onSelect,
}: {
  area: string;
  selectedDay: string;
  onSelect: (day: string) => void;
}) {
  const { locale } = useLanguage();
  const en = locale === "en";
  const date = new Intl.DateTimeFormat(en ? "en-GB" : "bn-BD", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "Asia/Dhaka",
  });
  const minutes = new Intl.NumberFormat(en ? "en-GB" : "bn-BD", {
    maximumFractionDigits: 1,
  });
  const formatDay = (day: string) =>
    date.format(new Date(`${day}T12:00:00+06:00`));
  const week = usePolling<PlannedWeek>(
    `/api/notices/planned-week?location_id=${encodeURIComponent(area)}`,
    "public",
  );
  const data = week.stale || week.error ? null : week.data;
  return (
    <Card
      title={
        en
          ? "Today and the next seven days · announced only"
          : "আজ ও আগামী সাত দিন · শুধু ঘোষিত সময়"
      }
      className="notice-week"
    >
      <p>
        {en
          ? "Bangladesh time. Remaining today and the next seven days. Overlapping notices count once. This is not actual downtime."
          : "বাংলাদেশ সময়। আজকের বাকি সময় ও পরের সাত দিন। একই সময়ে একাধিক ঘোষণা একবার গোনা হয়েছে। এটা প্রকৃত বিদ্যুৎ বন্ধের হিসাব নয়।"}
      </p>
      {week.loading && !data && (
        <p role="status">{en ? "Loading schedule…" : "সূচি লোড হচ্ছে…"}</p>
      )}
      {(week.stale || week.error) && (
        <p role="status">
          {en
            ? "The schedule could not be refreshed."
            : "সূচি হালনাগাদ করা যাচ্ছে না।"}{" "}
          <Button type="button" onClick={() => void week.refresh()}>
            {en ? "Try again" : "আবার চেষ্টা করুন"}
          </Button>
        </p>
      )}
      {data?.limited && (
        <p role="status">
          {en
            ? "The notice list is too large to count without risking an incomplete total."
            : "তালিকাটি বড় হওয়ায় ভুল বা অসম্পূর্ণ মোট সময় দেখানো হচ্ছে না।"}
        </p>
      )}
      {!!data?.days.length && (
        <ul className="notice-week-grid">
          {data.days.map((entry) => (
            <li key={entry.date}>
              <Button
                type="button"
                className="btn-outline notice-week-day"
                aria-pressed={selectedDay === entry.date}
                onClick={() => onSelect(entry.date)}
              >
                <span>{formatDay(entry.date)}</span>
                <span>
                  {entry.announced_minutes === null
                    ? en
                      ? "No verified notice"
                      : "যাচাই করা নোটিশ নেই"
                    : `${minutes.format(entry.announced_minutes)} ${en ? "min" : "মিনিট"}`}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
