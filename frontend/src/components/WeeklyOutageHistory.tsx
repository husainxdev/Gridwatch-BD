"use client";

import { useEffect, useState } from "react";
import { displayDigits, formatNumber } from "../bangla";
import { useTranslations } from "../language";
import { usePolling } from "../polling";
import { useSession } from "../session";
import { dhakaDay } from "./BanglaDatePicker";
import { Button, Card } from "./ui";

type WeeklySummary = {
  summary: {
    known_minutes: number;
    open: number;
    incomplete: number;
    contradictory: number;
    overlapping_records: boolean;
    daily: { date: string; known_minutes: number }[];
  };
};

export function WeeklyOutageHistory({ area }: { area: string }) {
  const t = useTranslations();
  const { user } = useSession();
  const [today, setToday] = useState("");
  useEffect(() => {
    const update = () => setToday(dhakaDay());
    update();
    const timer = window.setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const days = today
    ? Array.from({ length: 7 }, (_, index) =>
        new Date(Date.parse(today + "T00:00:00Z") + (index - 6) * 86400000)
          .toISOString()
          .slice(0, 10),
      )
    : [];
  const path =
    today && area && user
      ? "/api/history?" +
        new URLSearchParams({
          location_id: area,
          start: days[0] + "T00:00:00+06:00",
          end: new Date(
            Date.parse(today + "T00:00:00+06:00") + 86400000,
          ).toISOString(),
          status: "all",
          page_size: "1",
        })
      : null;
  const history = usePolling<WeeklySummary>(path, user?.id ?? "anonymous");
  const summary =
    !history.stale && !history.error ? history.data?.summary : null;
  const known = new Map(
    (summary?.daily ?? []).map((day) => [day.date, day.known_minutes]),
  );
  const maximum = Math.max(1, ...known.values());
  return (
    <Card title={t("গত ৭ দিনের ব্যক্তিগত বিভ্রাট")} className="weekly-history">
      <section aria-label={t("সাপ্তাহিক বিভ্রাটের চার্ট")}>
        <p className="hint">
          {t("আজসহ গত ৭ দিন · নির্বাচিত এলাকা · বাংলাদেশ সময়")}
        </p>
        <p>
          {t(
            "শুধু নিজের গৃহীত রিপোর্ট থেকে সম্পূর্ণ জানা বিভ্রাটের সময় দেখানো হয়েছে। তথ্য না থাকা মানে বিদ্যুৎ ছিল এমন নয়।",
          )}
        </p>
        {!today || history.loading ? (
          <p role="status">{t("সাপ্তাহিক ইতিহাস লোড হচ্ছে…")}</p>
        ) : !summary ? (
          <>
            <p role="status">{t("সাপ্তাহিক ইতিহাস এখন পাওয়া যাচ্ছে না।")}</p>
            <Button
              type="button"
              className="btn-outline"
              onClick={() => void history.refresh()}
            >
              {t("আবার চেষ্টা করুন")}
            </Button>
          </>
        ) : (
          <>
            <div className="weekly-history-total">
              <span>{t("রেকর্ড করা জানা সময়")}</span>
              <strong>
                {known.size
                  ? formatNumber(summary.known_minutes) + " " + t("মিনিট")
                  : t("এখনো তথ্য নেই")}
              </strong>
              <small>
                {t("রিপোর্টভিত্তিক হিসাব, প্রকৃত মোট বিভ্রাট নয়।")}
              </small>
            </div>
            <ul className="weekly-history-bars">
              {days.map((day) => {
                const value = known.get(day);
                return (
                  <li key={day} data-known-minutes={value ?? "unknown"}>
                    <time dateTime={day}>{displayDigits(day.slice(5))}</time>
                    <span className="weekly-history-track" aria-hidden="true">
                      {value !== undefined && (
                        <span
                          className="weekly-history-fill"
                          style={{ width: `${(value / maximum) * 100}%` }}
                        />
                      )}
                    </span>
                    <span className="weekly-history-value">
                      {value === undefined
                        ? t("এখনো তথ্য নেই")
                        : formatNumber(value) + " " + t("মিনিট")}
                    </span>
                  </li>
                );
              })}
            </ul>
            {summary.open + summary.incomplete + summary.contradictory > 0 && (
              <p className="hint">
                {t(
                  "খোলা, অসম্পূর্ণ বা অসঙ্গত রেকর্ডের অজানা সময় চার্টে যোগ করা হয়নি।",
                )}
              </p>
            )}
            <p className="hint">
              {t(
                "বারের দৈর্ঘ্য এই সাত দিনের সর্বোচ্চ জানা সময়ের তুলনায় দেখানো হয়েছে।",
              )}
            </p>
            <Button
              type="button"
              className="btn-outline"
              onClick={() => void history.refresh()}
            >
              {t("হালনাগাদ করুন")}
            </Button>
          </>
        )}
      </section>
    </Card>
  );
}
