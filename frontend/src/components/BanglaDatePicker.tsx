"use client";

import { useLanguage, useTranslations } from "../language";

import { useId, useState } from "react";
import { displayDigits, formatNumber } from "../bangla";
import { localInputTime } from "../client";
import { LuCalendar, LuChevronLeft, LuChevronRight } from "../icons";
import { Button, TextInput } from "./ui";

export function dhakaDay(offset = 0) {
  return localInputTime(new Date(Date.now() + offset * 86_400_000)).slice(
    0,
    10,
  );
}

const ascii = (text: string) =>
  text.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
const months = {
  bn: new Intl.DateTimeFormat("bn-BD", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }),
  en: new Intl.DateTimeFormat("en-BD", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }),
};

export function BanglaDatePicker({
  label,
  name,
  value,
  defaultValue,
  onChange,
  dateOnly = false,
  required = false,
}: {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  dateOnly?: boolean;
  required?: boolean;
}) {
  const { locale, t } = useLanguage();
  const id = useId();
  const [local, setLocal] = useState(defaultValue ?? "");
  const [calendar, setCalendar] = useState(false);
  const [visible, setVisible] = useState("");
  const [error, setError] = useState("");
  const current = value ?? local;
  const [year, month] = (visible || dhakaDay()).split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  function change(next: string) {
    setError("");
    setLocal(next);
    onChange?.(next);
  }
  function shift(direction: number) {
    setVisible(
      new Date(Date.UTC(year, month - 1 + direction, 1))
        .toISOString()
        .slice(0, 7),
    );
  }
  function validate(input: HTMLInputElement) {
    const [day, time] = ascii(input.value).trim().replace(" ", "T").split("T");
    const parsed = new Date(day + "T00:00:00Z");
    const validDate =
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(parsed.valueOf()) &&
      parsed.toISOString().slice(0, 10) === day;
    const message =
      (!input.value && !required) ||
      (validDate &&
        (dateOnly || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time ?? "")))
        ? ""
        : t("তারিখ ও সময়টি দেওয়া বিন্যাসে লিখুন।");
    input.setCustomValidity(message);
    setError(message);
  }
  return (
    <div className="field bangla-date">
      <label htmlFor={id}>{label}</label>
      <div className="bangla-date-input">
        <TextInput
          id={id}
          value={displayDigits(current.replace("T", " "))}
          placeholder={
            dateOnly ? t("বছর-মাস-দিন") : t("বছর-মাস-দিন ঘণ্টা:মিনিট")
          }
          aria-describedby={id + "-help"}
          aria-invalid={!!error}
          required={required}
          pattern={
            dateOnly
              ? t("[০-৯0-9]{4}-[০-৯0-9]{2}-[০-৯0-9]{2}")
              : t(
                  "[০-৯0-9]{4}-[০-৯0-9]{2}-[০-৯0-9]{2}[ T][০-৯0-9]{2}:[০-৯0-9]{2}",
                )
          }
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
            change(ascii(event.target.value).replace(" ", "T"));
            if (event.target.value.length === (dateOnly ? 10 : 16))
              validate(event.currentTarget);
          }}
          onInvalid={(event) => validate(event.currentTarget)}
          onBlur={(event) => validate(event.currentTarget)}
        />
        <Button
          type="button"
          className="btn-outline"
          aria-label={label + t(" ক্যালেন্ডার খুলুন")}
          aria-expanded={calendar}
          aria-controls={id + "-calendar"}
          onClick={() => {
            if (!calendar)
              setVisible(
                /^\d{4}-\d{2}/.test(current)
                  ? current.slice(0, 7)
                  : dhakaDay().slice(0, 7),
              );
            setCalendar(!calendar);
          }}
        >
          <LuCalendar aria-hidden="true" />
        </Button>
      </div>
      {name && <input type="hidden" name={name} value={current} />}
      <small id={id + "-help"} className={error ? "field-error" : "hint"}>
        {error ||
          (dateOnly
            ? t("যেমন ২০২৬-১২-০৮")
            : t("সময় বাংলাদেশের। যেমন ২০২৬-১২-০৮ ১৮:৩০"))}
      </small>
      <div
        id={id + "-calendar"}
        hidden={!calendar}
        className="bangla-calendar"
        onKeyDown={(event) => {
          if (event.key === "Escape" && calendar) {
            event.stopPropagation();
            setCalendar(false);
            document.getElementById(id)?.focus();
          }
        }}
      >
        <div className="bangla-calendar-nav">
          <Button
            type="button"
            aria-label={t("আগের মাস")}
            onClick={() => shift(-1)}
          >
            <LuChevronLeft aria-hidden="true" />
          </Button>
          <strong aria-live="polite">
            {displayDigits(months[locale].format(first))}
          </strong>
          <Button
            type="button"
            aria-label={t("পরের মাস")}
            onClick={() => shift(1)}
          >
            <LuChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="bangla-calendar-grid">
          {[
            t("রবি"),
            t("সোম"),
            t("মঙ্গল"),
            t("বুধ"),
            t("বৃহ"),
            t("শুক্র"),
            t("শনি"),
          ].map((day) => (
            <span key={day}>{day}</span>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, index) => (
            <span key={`spacer-${index}`} aria-hidden="true" />
          ))}
          {Array.from({ length: days }, (_, index) => {
            const day = index + 1;
            const iso =
              first.toISOString().slice(0, 7) +
              "-" +
              String(day).padStart(2, "0");
            return (
              <Button
                key={iso}
                type="button"
                className={
                  iso === current.slice(0, 10) ? "btn-primary" : "btn-ghost"
                }
                aria-pressed={iso === current.slice(0, 10)}
                onClick={() => {
                  const input = document.getElementById(
                    id,
                  ) as HTMLInputElement | null;
                  input?.setCustomValidity("");
                  change(
                    dateOnly
                      ? iso
                      : iso + "T" + (current.split("T")[1] || "09:00"),
                  );
                  setCalendar(false);
                  input?.focus();
                }}
              >
                {formatNumber(day)}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DateRangePresets({
  onChange,
}: {
  onChange: (start: string, end: string) => void;
}) {
  const t = useTranslations();
  return (
    <div className="inline-actions date-presets" aria-label={t("সময়সীমা")}>
      {[
        [0, t("আজ")],
        [-6, t("৭ দিন")],
        [-29, t("৩০ দিন")],
      ].map(([offset, label]) => (
        <Button
          type="button"
          className="btn-outline"
          key={label}
          onClick={() => onChange(dhakaDay(Number(offset)), dhakaDay())}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
