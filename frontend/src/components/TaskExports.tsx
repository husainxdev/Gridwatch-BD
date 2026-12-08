"use client";

import { useTranslations } from "../language";

import { shortTime } from "../client";
import type { Activity } from "../evidence-types";
import { LuCalendar, LuExternalLink } from "../icons";
import { Button } from "./ui";

const icsTime = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
const icsText = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");

function download(task: Activity, filename: string) {
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GridWatch BD//Task//BN",
    "BEGIN:VEVENT",
    `UID:${task.id}@gridwatch`,
    `DTSTAMP:${icsTime(new Date().toISOString())}`,
    `DTSTART:${icsTime(task.starts_at)}`,
    `DTEND:${icsTime(task.ends_at)}`,
    `SUMMARY:${icsText(task.title)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/calendar;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TaskExports({ task }: { task: Activity }) {
  const t = useTranslations();
  const google = new URLSearchParams({
    action: "TEMPLATE",
    text: task.title,
    dates: `${icsTime(task.starts_at)}/${icsTime(task.ends_at)}`,
  });
  const share = `${task.title}\n${shortTime(task.starts_at)} — ${shortTime(task.ends_at)}`;
  return (
    <div className="inline-actions">
      <Button
        type="button"
        className="btn-outline"
        onClick={() => download(task, t("কাজ.ics"))}
      >
        <LuCalendar aria-hidden="true" />
        {t(" ক্যালেন্ডার ফাইল")}
      </Button>
      <a
        className="btn btn-outline"
        target="_blank"
        rel="noopener noreferrer"
        href={`https://calendar.google.com/calendar/render?${google}`}
      >
        {t("গুগল ক্যালেন্ডার ")}
        <LuExternalLink aria-hidden="true" />
      </a>
      <a
        className="btn btn-outline"
        target="_blank"
        rel="noopener noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(share)}`}
      >
        {t("হোয়াটসঅ্যাপে শেয়ার ")}
        <LuExternalLink aria-hidden="true" />
      </a>
    </div>
  );
}
