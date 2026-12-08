"use client";

import { useTranslations } from "../language";

import { useRef, useState, type FormEvent } from "react";
import { api, shortTime } from "../client";
import type { PlanWindow } from "../evidence-types";
import { BanglaDatePicker, dhakaDay } from "./BanglaDatePicker";
import { LuPlus } from "../icons";
import { Button, Card, Field, Select, TextInput } from "./ui";
import { formatNumber } from "../bangla";

type Task = { title: string; minutes: number };
type Result = {
  items: { title: string; slot: PlanWindow | null }[];
  reason: string | null;
};
const blank = () => ({ title: "", minutes: 60 });

export function AutoPlan({
  area,
  apply,
}: {
  area: string;
  apply: (title: string, window: PlanWindow) => void;
}) {
  const t = useTranslations();
  const [day, setDay] = useState(dhakaDay);
  const [tasks, setTasks] = useState<Task[]>([blank()]);
  const drag = useRef<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function update(index: number, task: Task) {
    setResult(null);
    setTasks(tasks.map((item, i) => (index === i ? task : item)));
  }
  function reorder(from: number, to: number) {
    if (from === to || to < 0 || to >= tasks.length) return;
    const next = [...tasks];
    next.splice(to, 0, ...next.splice(from, 1));
    setResult(null);
    setTasks(next);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    setError("");
    try {
      setResult(
        await api<Result>("/api/activities/auto-plan", {
          method: "POST",
          body: JSON.stringify({ location_id: area, day, tasks }),
        }),
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title={t("একসঙ্গে কয়েকটি কাজের সময় সাজান")}>
      <p>
        {t(
          "বেছে নেওয়া দিনের ঘোষণা ও সংরক্ষিত কাজ মিলিয়ে সময়ের প্রস্তাব দেখুন।",
        )}
      </p>
      <form className="form-stack" onSubmit={submit}>
        <fieldset className="form-stack" disabled={busy}>
          <BanglaDatePicker
            label={t("পরিকল্পনার দিন")}
            dateOnly
            required
            value={day}
            onChange={(value) => {
              setDay(value);
              setResult(null);
            }}
          />
          {tasks.map((task, index) => (
            <div
              key={index}
              className="auto-task-row"
              draggable={tasks.length > 1}
              onDragStart={(event) => {
                drag.current = index;
                event.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (drag.current !== null) reorder(drag.current, index);
                drag.current = null;
              }}
            >
              <Field label={t("কাজ {0}", formatNumber(index + 1))}>
                <TextInput
                  required
                  maxLength={160}
                  value={task.title}
                  onChange={(event) =>
                    update(index, { ...task, title: event.target.value })
                  }
                />
              </Field>
              <Field label={t("সময়কাল")}>
                <Select
                  value={task.minutes}
                  onChange={(event) =>
                    update(index, {
                      ...task,
                      minutes: Number(event.target.value),
                    })
                  }
                >
                  {[30, 60, 90, 120, 240].map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {formatNumber(minutes)}
                      {t(" মিনিট")}
                    </option>
                  ))}
                </Select>
              </Field>
              {tasks.length > 1 && (
                <div className="inline-actions">
                  <Button
                    className="btn-outline"
                    type="button"
                    disabled={index === 0}
                    onClick={() => reorder(index, index - 1)}
                  >
                    {t("আগে নিন")}
                  </Button>
                  <Button
                    className="btn-outline"
                    type="button"
                    disabled={index === tasks.length - 1}
                    onClick={() => reorder(index, index + 1)}
                  >
                    {t("পরে নিন")}
                  </Button>
                  <Button
                    className="btn-outline"
                    type="button"
                    aria-label={t("কাজ {0} সরান", formatNumber(index + 1))}
                    onClick={() => {
                      setResult(null);
                      setTasks(tasks.filter((_, i) => i !== index));
                    }}
                  >
                    {t("সরান")}
                  </Button>
                </div>
              )}
            </div>
          ))}
          <div className="inline-actions">
            {tasks.length < 8 && (
              <Button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setResult(null);
                  setTasks([...tasks, blank()]);
                }}
              >
                <LuPlus aria-hidden="true" />
                {t(" আরেকটি কাজ")}
              </Button>
            )}
            <Button className="btn-primary">
              {busy ? t("সময় খোঁজা হচ্ছে…") : t("সময়ের প্রস্তাব দেখুন")}
            </Button>
          </div>
        </fieldset>
      </form>
      {error && <p role="alert">{t(error)}</p>}
      {result?.reason && <p role="status">{result.reason}</p>}
      {!!result?.items.length && (
        <ol>
          {result.items.map(({ title, slot }, index) => (
            <li key={index}>
              <strong>{title}</strong>
              <p>
                {slot
                  ? t(
                      "প্রকাশিত সূচি অনুযায়ী {0} — {1} সময়ে কোনো নোটিশ নেই।",
                      shortTime(slot.starts_at),
                      shortTime(slot.ends_at),
                    )
                  : t("এই দিনের মধ্যে কাজটির জন্য সময় পাওয়া যায়নি।")}
              </p>
              {slot && (
                <Button
                  className="btn-outline"
                  type="button"
                  onClick={() => apply(title, slot)}
                >
                  {t("এই সময় ব্যবহার করুন")}
                </Button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
