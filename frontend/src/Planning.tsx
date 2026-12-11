import { usePlaceLabel, useTranslations } from "./language";
import { AutoPlan } from "./components/AutoPlan";
import { TaskExports } from "./components/TaskExports";
import { TodayPlan } from "./components/DailyPlan";
import {
  LuBookOpen,
  LuClipboard,
  LuClock,
  LuLayoutGrid,
  LuZap,
  LuCircleCheck,
  LuCircleAlert,
} from "./icons";
import { NoticeProvenance } from "./components/NoticeEvidence";
import {
  ResultRegion,
  SkeletonLine,
  SkeletonMessage,
} from "./components/Skeleton";
import { AreaControl } from "./components/AreaControl";
import { useSelectedArea } from "./selected-area";
import { useSession } from "./session";
import { usePolling } from "./polling";
import { formatNumber, displayDigits } from "./bangla";
import {
  BanglaDatePicker,
  DateRangePresets,
  dhakaDay,
} from "./components/BanglaDatePicker";
import { CommunityReportBadge } from "./components/CommunityReports";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "./navigation";
import toast from "react-hot-toast";
import { api, bdToIso, localInputTime, shortTime } from "./client";
import {
  Card,
  Badge,
  EmptyState,
  RecordCard,
  PageHeading,
  TextInput,
  Select,
  Button,
  Field,
  PageBanner,
} from "./components/ui";
import { useList, useRequest } from "./management";

import type {
  Activity,
  ActivityDetail,
  TaskClashResult,
  Report,
  Page,
} from "./evidence-types";

const taskTemplates = [
  { name: "অনলাইন ক্লাস", hours: 1, icon: LuBookOpen },
  { name: "পানির পাম্প", hours: 1, icon: LuZap },
  { name: "ফ্রিজ/ফ্রিজার", hours: 2, icon: LuLayoutGrid },
  { name: "অফিস/ফ্রিল্যান্স", hours: 4, icon: LuClipboard },
  { name: "পরীক্ষার পড়া", hours: 2, icon: LuBookOpen },
  { name: "ইস্ত্রি/ওয়াশিং", hours: 1, icon: LuClock },
];

function CheckResult({ check }: { check: TaskClashResult }) {
  const t = useTranslations();
  return (
    <RecordCard
      as="section"
      aria-label={t("সময় মেলানোর ফল")}
      className={`task-verdict task-verdict-${check.verdict}`}
    >
      {check.verdict === "clear" ? (
        <LuCircleCheck aria-hidden="true" />
      ) : (
        <LuCircleAlert aria-hidden="true" />
      )}
      <Badge>
        {check.verdict === "conflict"
          ? t("সংঘাত")
          : check.verdict === "uncertain"
            ? t("ঝুঁকি আছে")
            : t("ঘোষিত সূচিতে সংঘাত নেই")}
      </Badge>
      <h3>{t(check.verdict_label)}</h3>
      <p>
        {t("নিশ্চিত নামযুক্ত / স্পষ্ট সমগ্র এলাকার ঘোষণায় সম্মিলিত সময়:")}{" "}
        {formatNumber(check.affected_minutes)}
        {t(" মিনিট। মিলে যাওয়া অংশ একবার গণনা হয়েছে।")}
      </p>
      <p>{t(check.disclaimer)}</p>
      <p>
        {t("কাজের সময় সর্বশেষ মেলানো হয়েছে: ")}
        {shortTime(check.checked_at)}
      </p>
      {[...check.conflicts, ...check.uncertain].map((x) => (
        <RecordCard key={x.id}>
          <strong>{x.notice.title}</strong>
          <span>{t(x.coverage_label)}</span>
          <span>
            {t("কাজের প্রভাবিত অংশ: ")}
            {shortTime(x.affected_start)} → {shortTime(x.affected_end)}
          </span>
          <NoticeProvenance notice={x.notice} linkLabel={t("মূল ঘোষণা")} />
          <span>
            {t("সর্বশেষ পরিবর্তন: ")}
            {shortTime(x.updated_at)}
            {t(" · সংস্করণ")} {formatNumber(x.version)}
          </span>
        </RecordCard>
      ))}
    </RecordCard>
  );
}
type TaskWarning = {
  id: string;
  version: number;
  verdict: "conflict" | "uncertain" | "clear" | "unknown";
  affected_minutes: number | null;
};

function TaskWarningLabel({
  warning,
  loading,
}: {
  warning?: TaskWarning;
  loading: boolean;
}) {
  const t = useTranslations();
  const verdict = warning?.verdict ?? "unknown";
  const label = loading
    ? t("ঘোষিত সময় যাচাই হচ্ছে…")
    : verdict === "conflict"
      ? t("ঘোষিত বিদ্যুৎ-বিরতির সঙ্গে সংঘাত")
      : verdict === "uncertain"
        ? t("ঘোষণার আওতা অনিশ্চিত")
        : verdict === "clear"
          ? t("মিলে যায় এমন ঘোষণা পাওয়া যায়নি")
          : t("সময়ের মিল এখন নিশ্চিত নয়");
  return (
    <div
      className={`task-warning task-warning-${loading ? "unknown" : verdict}`}
    >
      <span>
        {verdict === "conflict" && !loading && (
          <LuCircleAlert aria-hidden="true" />
        )}
        {label}
      </span>
      {!loading &&
        verdict === "conflict" &&
        warning?.affected_minutes != null && (
          <small>
            {t(
              "মিলে যাওয়া সময়: {0} মিনিট",
              formatNumber(warning.affected_minutes),
            )}
          </small>
        )}
    </div>
  );
}

export function ActivitiesPage() {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const [params] = useSearchParams();
  const selection = useSelectedArea();
  const area = selection.loading ? "" : selection.area?.id || "";
  const [version, setVersion] = useState(0);
  const list = useList<Activity>("/api/activities", version, area);
  const { user } = useSession();
  const taskIds = (list.data?.items ?? [])
    .filter(
      (task) =>
        task.location_id === area && Date.parse(task.ends_at) > Date.now(),
    )
    .map((task) => task.id)
    .sort();
  const warningQuery = new URLSearchParams();
  taskIds.forEach((id) => warningQuery.append("activity_ids", id));
  warningQuery.set("v", String(version));
  const warnings = usePolling<{ items: TaskWarning[]; checked_at: string }>(
    user && area && taskIds.length && !list.loading && !list.error
      ? `/api/activities/conflicts?${warningQuery}`
      : null,
    user?.id ?? "anonymous",
  );
  const [title, setTitle] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const [edit, setEdit] = useState<Activity | null>(null),
    [check, setCheck] = useState<TaskClashResult | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const [duration, setDuration] = useState(1);
  const [repeat, setRepeat] = useState("none");
  const [preview, setPreview] = useState<TaskClashResult | null>(null);
  const [previewError, setPreviewError] = useState("");
  useEffect(() => {
    setPreview(null);
    setPreviewError("");
    if (
      !area ||
      !validDay(start.slice(0, 10)) ||
      !validDay(end.slice(0, 10)) ||
      !/^.{10}T[0-2]\d:[0-5]\d$/.test(start) ||
      !/^.{10}T[0-2]\d:[0-5]\d$/.test(end) ||
      end <= start
    )
      return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await api<TaskClashResult>("/api/activities/check", {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            location_id: area,
            starts_at: bdToIso(start),
            ends_at: bdToIso(end),
            activity_id: edit?.id,
          }),
        });
        if (!controller.signal.aborted) setPreview(result);
      } catch (cause) {
        if (!controller.signal.aborted)
          setPreviewError((cause as Error).message);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [area, start, end, edit?.id]);

  function chooseStart(value: string, hours = duration) {
    setStart(value);
    setSelected("");
    if (hours > 0) {
      const parsed = new Date(value + ":00+06:00");
      if (Number.isFinite(parsed.valueOf()))
        setEnd(localInputTime(new Date(parsed.valueOf() + hours * 3_600_000)));
    }
  }
  function changeStep(next: number) {
    setStep(next);
    requestAnimationFrame(() =>
      document.getElementById("task-step-title")?.focus(),
    );
  }
  function startPreset(value: string) {
    chooseStart(value);
  }
  useEffect(() => {
    setCheck(null);
  }, [area, title, start, end]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (step < 3) {
      changeStep(step + 1);
      return;
    }
    setError("");
    setCheck(null);
    if (!area || !title.trim() || !start || !end) {
      setError(t("এলাকা, কাজের নাম এবং শুরু ও শেষের সময় দিন।"));
      return;
    }
    setBusy(true);
    try {
      const times = {
        location_id: area,
        starts_at: bdToIso(start),
        ends_at: bdToIso(end),
      };
      if (
        localInputTime(new Date(times.starts_at)) !== start ||
        localInputTime(new Date(times.ends_at)) !== end
      ) {
        setError(t("সঠিক তারিখ ও সময় দিন।"));
        return;
      }
      const item = await api<Activity>(
        edit ? `/api/activities/${edit.id}` : "/api/activities",
        {
          method: edit ? "PUT" : "POST",
          body: JSON.stringify({
            ...times,
            title,
            version: edit?.version || 1,
            ...(edit ? {} : { repeat }),
          }),
        },
      );
      toast.success(
        item.saved_count && item.saved_count > 1
          ? t("{0}টি কাজ সংরক্ষিত", formatNumber(item.saved_count))
          : t("কাজ সংরক্ষিত"),
      );
      setEdit(item);
      setVersion((v) => v + 1);
      const fresh = await api<ActivityDetail>(`/api/activities/${item.id}`);
      setCheck(fresh.check);
    } catch (e) {
      setError(
        e instanceof RangeError
          ? t("সঠিক তারিখ ও সময় দিন।")
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  async function view(item: Activity) {
    if (busy) return;
    setBusy(true);
    setError("");
    setCheck(null);
    try {
      const fresh = await api<ActivityDetail>(`/api/activities/${item.id}`);
      if (fresh.location_id !== area) await selection.choose(fresh.location_id);
      setTitle(fresh.title);
      setStart(localInputTime(new Date(fresh.starts_at)));
      setEnd(localInputTime(new Date(fresh.ends_at)));
      setEdit(fresh);
      setDuration(0);
      changeStep(3);
      // Display check after form-state effect clears any previous result.
      setSelected(fresh.id);
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleReminder(task: Activity) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const updated = await api<Activity>(
        `/api/activities/${task.id}/reminder`,
        {
          method: "PUT",
          body: JSON.stringify({
            enabled: !task.reminder_enabled,
            version: task.version,
          }),
        },
      );
      if (edit?.id === updated.id) setEdit(updated);
      setVersion((value) => value + 1);
      toast.success(
        updated.reminder_enabled
          ? t("স্মরণিকা চালু হয়েছে।")
          : t("স্মরণিকা বন্ধ হয়েছে।"),
      );
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [selected, setSelected] = useState("");
  return (
    <>
      <PageBanner>
        <PageHeading>{t("কাজের সময় ও ঘোষণার মিল")}</PageHeading>
        <p>{t("আপনার কাজের সময় ঘোষিত সময়সূচির সাথে মেলে কি না দেখুন।")}</p>
      </PageBanner>
      <AreaControl />
      {!area ? (
        selection.loading ? (
          <SkeletonLine />
        ) : (
          <EmptyState
            title={t("আগে এলাকা বেছে নিন")}
            action={{
              label: t("এলাকা নির্বাচন করুন"),
              onClick: (event) => selection.open(event.currentTarget),
            }}
          >
            {t("এলাকার ঘোষণার সঙ্গে মিলিয়ে কাজের সময় ঠিক করুন।")}
          </EmptyState>
        )
      ) : (
        <div className="admin-grid activity-grid">
          <Card title={edit ? t("সংরক্ষিত কাজ সম্পাদনা") : t("নতুন কাজ")}>
            <ol className="task-steps" aria-label={t("কাজ সংরক্ষণের ধাপ")}>
              {[t("কাজ"), t("এলাকা"), t("সময়")].map((label, index) => (
                <li
                  key={label}
                  aria-current={index + 1 === step ? "step" : undefined}
                >
                  {formatNumber(index + 1)} {label}
                </li>
              ))}
            </ol>
            <form id="task-form" className="form-stack" onSubmit={submit}>
              <fieldset disabled={busy} className="form-stack">
                <h3 id="task-step-title" tabIndex={-1}>
                  {
                    [
                      t("কাজের নাম"),
                      t("এলাকা নিশ্চিত করুন"),
                      t("কাজের সময় ঠিক করুন"),
                    ][step - 1]
                  }
                </h3>
                {step === 1 && (
                  <>
                    <Field label={t("কাজের নাম")}>
                      <TextInput
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          setSelected("");
                        }}
                        maxLength={160}
                        required
                      />
                    </Field>
                    <div className="inline-actions task-templates">
                      {taskTemplates.map(({ name, hours, icon: Icon }) => (
                        <Button
                          type="button"
                          className="btn-outline"
                          key={name}
                          aria-pressed={title === t(name)}
                          onClick={() => {
                            setTitle(t(name));
                            setDuration(hours);
                            if (start) chooseStart(start, hours);
                          }}
                        >
                          <Icon aria-hidden="true" />
                          {t(name)}
                        </Button>
                      ))}
                    </div>
                    <details className="task-context">
                      <summary>{t("আরও কাজের ধরন")}</summary>
                      <div className="inline-actions">
                        {[
                          t("সেহরি"),
                          t("ইফতার"),
                          t("পরীক্ষা"),
                          t("নামাজের প্রস্তুতি"),
                        ].map((name) => (
                          <Button
                            key={name}
                            type="button"
                            className="btn-outline"
                            onClick={() => {
                              setTitle(t(name));
                              setDuration(0);
                              setSelected("");
                            }}
                          >
                            {t(name)}
                          </Button>
                        ))}
                      </div>
                      <p className="hint">
                        {t("নিজের এলাকার সময় জেনে নির্দিষ্ট সময়টি লিখুন।")}
                      </p>
                    </details>
                  </>
                )}
                {step === 2 && (
                  <>
                    <p>
                      {placeLabel(
                        selection.area?.name_bn,
                        selection.area?.name_en,
                      )}
                    </p>
                    <Button
                      className="btn-outline"
                      type="button"
                      onClick={(event) => selection.open(event.currentTarget)}
                    >
                      {t("এলাকা বদলান")}
                    </Button>
                  </>
                )}
                {step === 3 && (
                  <>
                    <div
                      className="inline-actions"
                      aria-label={t("সময়ের প্রস্তাব")}
                    >
                      <Button
                        type="button"
                        className="btn-outline"
                        onClick={() => startPreset(localInputTime(new Date()))}
                      >
                        {t("আজ")}
                      </Button>
                      <Button
                        type="button"
                        className="btn-outline"
                        onClick={() => startPreset(dhakaDay(1) + "T09:00")}
                      >
                        {t("কাল")}
                      </Button>
                      <Button
                        type="button"
                        className="btn-outline"
                        onClick={() => startPreset(dhakaDay() + "T21:00")}
                      >
                        {t("আজ রাত")}
                      </Button>
                      <Button
                        type="button"
                        className="btn-outline"
                        onClick={() =>
                          startPreset(
                            localInputTime(
                              new Date(Date.now() + 3 * 3_600_000),
                            ),
                          )
                        }
                      >
                        {t("আগামী ৩ ঘণ্টা")}
                      </Button>
                    </div>
                    <BanglaDatePicker
                      label={t("শুরু")}
                      value={start}
                      onChange={chooseStart}
                      required
                    />
                    <div
                      className="inline-actions"
                      aria-label={t("কাজের সময়কাল")}
                    >
                      {[1, 2, 4, 0].map((hours) => (
                        <Button
                          type="button"
                          className="btn-outline"
                          key={hours}
                          aria-pressed={hours === duration}
                          onClick={() => {
                            setDuration(hours);
                            if (start) chooseStart(start, hours);
                          }}
                        >
                          {hours
                            ? formatNumber(hours) + t(" ঘণ্টা")
                            : t("কাস্টম")}
                        </Button>
                      ))}
                    </div>
                    <BanglaDatePicker
                      label={t("শেষ")}
                      value={end}
                      onChange={(value) => {
                        setEnd(value);
                        setDuration(0);
                        setSelected("");
                      }}
                      required
                    />
                    <p className="hint">
                      {t(
                        "একটি কাজ সর্বোচ্চ ৭ দিনের হতে পারে। পুনরাবৃত্তি বাছলে পরের ৭ দিনের জন্য আলাদা কাজ তৈরি হবে।",
                      )}
                    </p>
                    {!edit && (
                      <Field label={t("পুনরাবৃত্তি")}>
                        <Select
                          value={repeat}
                          onChange={(event) => setRepeat(event.target.value)}
                        >
                          <option value="none">{t("একবার")}</option>
                          <option value="daily">{t("প্রতিদিন")}</option>
                          <option value="weekdays">
                            {t("সপ্তাহে ৫ দিন (রবি–বৃহস্পতি)")}
                          </option>
                        </Select>
                      </Field>
                    )}
                  </>
                )}
                <div className="inline-actions task-form-actions">
                  {step > 1 && (
                    <Button
                      className="btn-outline"
                      type="button"
                      onClick={() => changeStep(step - 1)}
                    >
                      {t("আগের ধাপ")}
                    </Button>
                  )}
                  <Button className="btn-primary">
                    {busy
                      ? t("অপেক্ষা করুন…")
                      : step === 1
                        ? t("এলাকা দেখুন")
                        : step === 2
                          ? t("সময় বাছুন")
                          : t("সংরক্ষণ ও মিলিয়ে দেখুন")}
                  </Button>
                  {edit && (
                    <Button
                      type="button"
                      onClick={() => {
                        setEdit(null);
                        setTitle("");
                        setStart("");
                        setEnd("");
                        setCheck(null);
                        setSelected("");
                        changeStep(1);
                      }}
                    >
                      {t("নতুন কাজ")}
                    </Button>
                  )}
                </div>
              </fieldset>
              {error && (
                <p className="field-error" role="alert">
                  {t(error)}
                </p>
              )}
            </form>
            {check && edit?.location_id === area && (
              <CheckResult check={check} />
            )}
            {selected && edit?.location_id === area && !check && (
              <FreshActivity id={selected} version={version} />
            )}
            {step === 3 && preview && preview.verdict !== "clear" && (
              <CheckResult check={preview} />
            )}
            {step === 3 && preview?.plan && (
              <TodayPlan
                plan={preview.plan}
                loading={false}
                failed={false}
                draft
              />
            )}
            {step === 3 && previewError && (
              <p role="status" className="field-error">
                {t(previewError)}
              </p>
            )}
          </Card>
          <Card title={t("আমার সংরক্ষিত কাজ")}>
            <p className="hint">
              {t(
                "স্মরণিকা চালু থাকলে কাজ শুরুর ৩০ মিনিট আগে থেকে ড্যাশবোর্ডে দেখা যাবে।",
              )}
            </p>
            <p className="hint">
              {t(
                "ঘোষিত সময়ের মিল স্বয়ংক্রিয়ভাবে হালনাগাদ হয়। সংঘাত না পাওয়া বিদ্যুৎ থাকার নিশ্চয়তা নয়।",
              )}
            </p>
            <Field label={t("কাজ খুঁজুন")}>
              <TextInput
                value={params.get("search") || ""}
                onChange={(e) => list.update("search", e.target.value)}
              />
            </Field>
            {list.loading && (
              <SkeletonMessage>{t("সংরক্ষিত কাজ লোড হচ্ছে…")}</SkeletonMessage>
            )}
            <ResultRegion
              busy={list.loading}
              className="task-result-region"
              label={t("সংরক্ষিত কাজের তালিকা")}
            >
              {list.loading &&
                [0, 1].map((row) => (
                  <RecordCard key={row} className="task-result-card">
                    <SkeletonLine width="medium" />
                    <SkeletonLine />
                    <span className="skeleton-action" aria-hidden="true" />
                    <span
                      className="skeleton-action skeleton-action-short"
                      aria-hidden="true"
                    />
                  </RecordCard>
                ))}
              {list.error && <p role="alert">{t(list.error)}</p>}
              {!list.loading &&
                list.data?.items.map((x) => (
                  <RecordCard key={x.id} className="task-result-card">
                    <strong>{x.title}</strong>
                    {x.status_label && <Badge>{t(x.status_label)}</Badge>}
                    {Date.parse(x.ends_at) > Date.now() && (
                      <TaskWarningLabel
                        loading={warnings.loading}
                        warning={
                          warnings.stale || warnings.error
                            ? undefined
                            : warnings.data?.items.find(
                                (item) =>
                                  item.id === x.id &&
                                  item.version === x.version,
                              )
                        }
                      />
                    )}
                    <span>
                      {shortTime(x.starts_at)} → {shortTime(x.ends_at)}
                    </span>
                    <Button
                      type="button"
                      className="btn-outline"
                      aria-pressed={x.reminder_enabled}
                      aria-label={t("স্মরণিকা · {0}", x.title)}
                      disabled={busy}
                      onClick={() => void toggleReminder(x)}
                    >
                      {x.reminder_enabled
                        ? t("স্মরণিকা চালু")
                        : t("স্মরণিকা বন্ধ")}
                    </Button>
                    <Button disabled={busy} onClick={() => view(x)}>
                      {t("সম্পাদনা ও নতুন করে পরীক্ষা")}
                    </Button>
                    <Button
                      className="btn-outline"
                      disabled={busy}
                      onClick={async () => {
                        if (
                          !confirm(
                            t(
                              "শুধু এই সংরক্ষিত কাজটি মুছবেন? ঘোষণাগুলো অক্ষত থাকবে।",
                            ),
                          )
                        )
                          return;
                        setBusy(true);
                        try {
                          await api(
                            `/api/activities/${x.id}?version=${x.version}`,
                            {
                              method: "DELETE",
                            },
                          );
                          toast.success(t("কাজ মুছে গেছে"));
                          setVersion((v) => v + 1);
                          if (edit?.id === x.id) {
                            setEdit(null);
                            setCheck(null);
                            setSelected("");
                          }
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {t("মুছুন")}
                    </Button>
                    <TaskExports task={x} />
                  </RecordCard>
                ))}
              {!list.loading && list.data?.total === 0 && (
                <>
                  <EmptyState
                    title={t("সংরক্ষিত কাজ নেই")}
                    action={{
                      label: t("নতুন কাজ যোগ করুন"),
                      onClick: () => changeStep(1),
                    }}
                  >
                    {t("একটি কাজ যোগ করলে সময় ও স্মরণিকা এখানে পাবেন।")}
                  </EmptyState>
                  <RecordCard>
                    <Badge>{t("নমুনা")}</Badge>
                    <strong>{t("অনলাইন ক্লাস")}</strong>
                    <span>{t("সকাল ৯:০০ — সকাল ১০:০০")}</span>
                  </RecordCard>
                </>
              )}
            </ResultRegion>
            {!!list.data && list.data.total > 10 && (
              <div className="pager">
                <Button
                  disabled={list.page <= 1}
                  onClick={() => list.update("page", String(list.page - 1))}
                >
                  {t("পূর্ববর্তী")}
                </Button>
                <span>
                  {t("মোট ")}
                  {formatNumber(list.data?.total)}
                </span>
                <Button
                  disabled={!list.data || list.page * 10 >= list.data.total}
                  onClick={() => list.update("page", String(list.page + 1))}
                >
                  {t("পরবর্তী")}
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}
      {area && (
        <AutoPlan
          key={area}
          area={area}
          apply={(name, slot) => {
            setEdit(null);
            setTitle(name);
            setStart(localInputTime(new Date(slot.starts_at)));
            setEnd(localInputTime(new Date(slot.ends_at)));
            setDuration(0);
            setSelected("");
            changeStep(3);
          }}
        />
      )}
    </>
  );
}
function FreshActivity({ id, version }: { id: string; version: number }) {
  const t = useTranslations();
  const result = useRequest<ActivityDetail>(
    `/api/activities/${id}?v=${version}`,
  );
  return (
    <>
      {result.loading && (
        <p role="status">{t("বর্তমান ঘোষণার সঙ্গে মিলছে…")}</p>
      )}
      {result.error && <p role="alert">{t(result.error)}</p>}
      {result.data && <CheckResult check={result.data.check} />}
    </>
  );
}
type Episode = {
  id: string;
  started_at: string | null;
  ended_at: string | null;
  is_open: boolean;
  duration_minutes: number | null;
  accepted_observations: number;
  reviewed_observations: number;
};
type History = {
  items: Episode[];
  total: number;
  summary: {
    recorded_episodes: number;
    starting_in_range: number;
    completed: number;
    open: number;
    incomplete: number;
    contradictory: number;
    overlapping_records: boolean;
    known_minutes: number;
    average_completed_minutes: number | null;
    daily: { date: string; known_minutes: number }[];
  };
};
export function HistoryPage() {
  const t = useTranslations();
  const [params, setParams] = useSearchParams();
  const selection = useSelectedArea();
  const area = selection.loading ? "" : (selection.area?.id ?? "");
  const [custom, setCustom] = useState(false);
  const [range, setRange] = useState(() => ({
    start: params.get("start") || dhakaDay(-29),
    end: params.get("end") || dhakaDay(),
  }));
  const rangeStart = params.get("start");
  const rangeEnd = params.get("end");
  useEffect(() => {
    setRange({
      start: rangeStart || dhakaDay(-29),
      end: rangeEnd || dhakaDay(),
    });
  }, [rangeStart, rangeEnd]);
  const status = params.get("status") || "all";
  const sort = params.get("sort") || "newest";
  const page = Math.max(1, Number(params.get("page")) || 1);
  function update(change: Record<string, string>) {
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (!("page" in change)) next.delete("page");
      for (const [key, value] of Object.entries(change)) next.set(key, value);
      return next;
    });
  }
  function changeRange(start: string, end: string) {
    setRange({ start, end });
    if (validDay(start) && validDay(end) && start <= end)
      update({ start, end });
  }
  return (
    <>
      <PageBanner>
        <PageHeading>{t("আমার ইতিহাস")}</PageHeading>
      </PageBanner>
      <AreaControl />
      <p className="hint">
        {t(
          "এখানে আপনার নিজের রিপোর্ট দেখানো হয়। রিপোর্টবিহীন দিন বিদ্যুৎ থাকার প্রমাণ নয়।",
        )}
      </p>
      {!area ? (
        selection.loading ? (
          <SkeletonLine />
        ) : (
          <EmptyState
            title={t("আগে এলাকা বেছে নিন")}
            action={{
              label: t("এলাকা নির্বাচন করুন"),
              onClick: (event) => selection.open(event.currentTarget),
            }}
          >
            {t("আপনার এলাকার আগের রিপোর্টগুলো দেখতে একটি এলাকা বেছে নিন।")}
          </EmptyState>
        )
      ) : (
        <>
          <Card title={t("রিপোর্ট ছাঁকুন")}>
            <DateRangePresets
              onChange={(start, end) => {
                setCustom(false);
                changeRange(start, end);
              }}
            />
            <Button
              className="btn-outline"
              type="button"
              aria-expanded={custom}
              onClick={() => setCustom(!custom)}
            >
              {t("কাস্টম")}
            </Button>
            <p className="hint">
              {t("সময়সীমা ")}
              {displayDigits(range.start)} — {displayDigits(range.end)}
            </p>
            <div className="history-filters">
              {custom && (
                <>
                  <BanglaDatePicker
                    label={t("শুরুর তারিখ")}
                    dateOnly
                    value={range.start}
                    onChange={(start) => changeRange(start, range.end)}
                  />
                  <BanglaDatePicker
                    label={t("শেষ তারিখ (এই দিনসহ)")}
                    dateOnly
                    value={range.end}
                    onChange={(end) => changeRange(range.start, end)}
                  />
                </>
              )}
              <Field label={t("অবস্থা")}>
                <Select
                  value={status}
                  onChange={(event) => update({ status: event.target.value })}
                >
                  <option value="all">{t("সব")}</option>
                  <option value="accepted">{t("গৃহীত")}</option>
                  <option value="pending">{t("পর্যালোচনাধীন")}</option>
                  <option value="rejected">{t("প্রত্যাখ্যাত")}</option>
                  <option value="completed" hidden>
                    {t("সম্পূর্ণ বিভ্রাট")}
                  </option>
                  <option value="open" hidden>
                    {t("চলমান বিভ্রাট")}
                  </option>
                  <option value="incomplete" hidden>
                    {t("অসম্পূর্ণ বিভ্রাট")}
                  </option>
                </Select>
              </Field>
              <Field label={t("ক্রম")}>
                <Select
                  value={sort}
                  onChange={(event) => update({ sort: event.target.value })}
                >
                  <option value="newest">{t("নতুন আগে")}</option>
                  <option value="oldest">{t("পুরোনো আগে")}</option>
                </Select>
              </Field>
            </div>
          </Card>
          {validDay(range.start) &&
          validDay(range.end) &&
          range.start <= range.end ? (
            <HistoryResults
              area={area}
              start={range.start}
              end={range.end}
              status={status}
              sort={sort}
              page={page}
              move={(next) => update({ page: String(next) })}
            />
          ) : (
            <p role="alert" className="field-error">
              {t("শুরুর তারিখের সমান বা পরের একটি শেষ তারিখ দিন।")}
            </p>
          )}
        </>
      )}
    </>
  );
}

function validDay(day: string) {
  const parsed = new Date(day + "T00:00:00Z");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === day
  );
}

function HistoryResults({
  area,
  start,
  end,
  status,
  sort,
  page,
  move,
}: {
  area: string;
  start: string;
  end: string;
  status: string;
  sort: string;
  page: number;
  move: (n: number) => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const endExclusive = new Date(
    new Date(end + "T00:00:00+06:00").getTime() + 86400000,
  ).toISOString();
  const query = new URLSearchParams({
    location_id: area,
    start: start + "T00:00:00+06:00",
    end: endExclusive,
    status,
    sort,
    page: String(page),
    page_size: "10",
  });
  const reportQuery = new URLSearchParams(query);
  reportQuery.delete("status");
  if (["accepted", "pending", "rejected"].includes(status))
    reportQuery.set("moderation", status);
  const episodeStatus = ["completed", "open", "incomplete"].includes(status);
  if (!episodeStatus) {
    query.set("status", "all");
    query.set("page", "1");
  }
  const result = useRequest<History>(`/api/history?${query}`);
  const reports = useRequest<Page<Report>>(`/api/me/reports?${reportQuery}`);
  if (result.loading || reports.loading)
    return (
      <ResultRegion
        label={t("আমার রিপোর্ট")}
        busy
        className="task-result-region"
      >
        <SkeletonMessage>{t("ইতিহাস লোড হচ্ছে…")}</SkeletonMessage>
        <RecordCard>
          <SkeletonLine width="medium" />
          <SkeletonLine />
          <SkeletonLine width="short" />
        </RecordCard>
      </ResultRegion>
    );
  if (result.error || reports.error)
    return <p role="alert">{result.error || reports.error}</p>;
  if (!result.data || !reports.data) return null;
  const count = reports.data.total;
  const days =
    Math.round(
      (new Date(end).valueOf() - new Date(start).valueOf()) / 86_400_000,
    ) + 1;
  const { summary: s, items } = result.data;
  return (
    <>
      {!episodeStatus && (
        <Card title={t("আমার রিপোর্ট")}>
          <p>
            {t("বাছাই করা ")}
            {formatNumber(days)}
            {t(" দিনে ")}
            {formatNumber(count)}
            {t("টি রিপোর্ট")}
          </p>
          {!count && (
            <EmptyState
              title={t("এখনো কোনো রেকর্ড নেই।")}
              action={{
                label: t("রিপোর্ট করুন"),
                to: "/dashboard#dashboard-connection",
              }}
            >
              {t("আপনি রিপোর্ট করলে এখানে দেখা যাবে।")}
            </EmptyState>
          )}
          {reports.data.items.map((report) => (
            <RecordCard key={report.id}>
              <p>
                <time dateTime={report.observed_at}>
                  {shortTime(report.observed_at)}
                </time>{" "}
                · {placeLabel(report.location_name)}
              </p>
              <div className="inline-actions">
                <CommunityReportBadge />
                <Badge>{t(report.kind_label)}</Badge>
                <Badge>{t(report.moderation_label)}</Badge>
              </div>
              {report.note && <p>{report.note}</p>}
            </RecordCard>
          ))}
          {count > 10 && (
            <div className="pager">
              <Button disabled={page <= 1} onClick={() => move(page - 1)}>
                {t("পূর্ববর্তী")}
              </Button>
              <span>
                {formatNumber(page)} / {formatNumber(Math.ceil(count / 10))}
              </span>
              <Button
                disabled={page * 10 >= count}
                onClick={() => move(page + 1)}
              >
                {t("পরবর্তী")}
              </Button>
            </div>
          )}
        </Card>
      )}
      {(episodeStatus || items.length > 0) && (
        <>
          <Card title={t("রেকর্ডভিত্তিক ব্যক্তিগত সারাংশ")}>
            <p>
              {t("এই সময়সীমার সঙ্গে মেলে এমন ")}
              {formatNumber(s.recorded_episodes)}
              {t("টি বিভ্রাট। এর মধ্যে শুরু হয়েছে ")}
              {formatNumber(s.starting_in_range)}
              {t(
                "টি। অজানা শুরুতে শেষ পর্যবেক্ষণ ধরে সময়সীমা মিলিয়ে দেখা হয়েছে।",
              )}
            </p>
            <p>
              {t("সম্পূর্ণ: ")}
              {formatNumber(s.completed)}
              {t(" · খোলা:")} {formatNumber(s.open)}
              {t(" · অসম্পূর্ণ: ")}
              {formatNumber(s.incomplete)}
            </p>
            <p>
              {t("নির্বাচিত সময়সীমার মধ্যে সম্পূর্ণ জানা সময়কাল:")}{" "}
              <strong>
                {formatNumber(s.known_minutes)}
                {t(" মিনিট")}
              </strong>
              {t(
                "। একই সময় একবার গণনা করা হয়েছে এবং হিসাব নির্বাচিত সময়সীমার মধ্যেই রাখা হয়েছে।",
              )}
            </p>
            <p>
              {t("সম্পূর্ণ বিভ্রাটের গড় সময়কাল:")}{" "}
              {s.average_completed_minutes === null
                ? t("নির্ণয় করা যায়নি")
                : formatNumber(s.average_completed_minutes) + t(" মিনিট")}
              {t("। খোলা বা অজানা সময় গড়ে নেই।")}
            </p>
            {(s.overlapping_records || s.contradictory > 0) && (
              <p role="alert">
                {t(
                  "সময়ের অসঙ্গতি রয়েছে; মিলে যাওয়া অংশ একবার ধরে বিভ্রাটের সময় গণনা করা হয়েছে। গড় দেখানো হয়নি। পর্যালোচনা দরকার।",
                )}
              </p>
            )}
          </Card>
          <Card title={t("ব্যক্তিগত বিভ্রাটের রেকর্ড")}>
            <p>
              {process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true"
                ? t(
                    "এটি কাল্পনিক অনুশীলনের ব্যক্তিগত ইতিহাস; বাস্তব বিভ্রাটের পরিসংখ্যান নয়। পর্যালোচনাধীন ও প্রত্যাখ্যাত রিপোর্ট বাদ থাকে।",
                  )
                : t(
                    "একই বিভ্রাটে একাধিক রিপোর্ট থাকতে পারে। অগ্রহণযোগ্য রিপোর্ট বাদ দিয়ে ইতিহাস পুনর্গণনা হয়।",
                  )}
            </p>
            {items.map((x) => (
              <RecordCard key={x.id}>
                <strong>
                  {x.is_open
                    ? t("খোলা · ফেরার তথ্য নেই")
                    : x.duration_minutes === null
                      ? t("অসম্পূর্ণ সময়")
                      : t("সম্পূর্ণ")}
                </strong>
                <span>
                  {t("রিপোর্ট করা শুরু:")}{" "}
                  {x.started_at ? shortTime(x.started_at) : t("অজানা")}
                </span>
                <span>
                  {t("রিপোর্ট করা পুনরুদ্ধার:")}{" "}
                  {x.ended_at ? shortTime(x.ended_at) : t("অজানা")}
                </span>
                <span>
                  {t("সময়কাল:")}{" "}
                  {x.duration_minutes === null
                    ? t("অজানা")
                    : formatNumber(x.duration_minutes) + t(" মিনিট")}{" "}
                  {t("· গৃহীত পর্যবেক্ষণ ")}
                  {formatNumber(x.accepted_observations)}
                  {t(" · অ্যাডমিন পর্যালোচিত ")}
                  {formatNumber(x.reviewed_observations)}
                </span>
              </RecordCard>
            ))}
            {!items.length && (
              <p>
                {t(
                  "এই সময়সীমায় ব্যক্তিগত বিভ্রাটের রেকর্ড নেই। বিদ্যুৎ নিরবচ্ছিন্ন ছিল কি না, তা এখান থেকে জানা যায় না।",
                )}
              </p>
            )}
            {episodeStatus && result.data.total > 10 && (
              <div className="pager">
                <Button disabled={page <= 1} onClick={() => move(page - 1)}>
                  {t("পূর্ববর্তী")}
                </Button>
                <span>
                  {t("পৃষ্ঠা ")}
                  {formatNumber(page)}
                  {t(" · মোট")} {formatNumber(result.data.total)}
                </span>
                <Button
                  disabled={page * 10 >= result.data.total}
                  onClick={() => move(page + 1)}
                >
                  {t("পরবর্তী")}
                </Button>
              </div>
            )}
          </Card>
          <Card title={t("দিনভিত্তিক জানা সম্পূর্ণ সময় · বাংলাদেশ সময়")}>
            <p>
              {t(
                "মধ্যরাত পার হলে সময় আলাদা দিনে ভাগ হয়েছে। শুধু সময়কাল জানা আছে এমন দিন দেখানো হয়।",
              )}
            </p>
            {s.daily.length ? (
              <table className="table">
                <caption>
                  {t(
                    "রেকর্ড করা ব্যক্তিগত সময়; পূর্ণ বিদ্যুৎ নির্ভরযোগ্যতার পরিসংখ্যান নয়",
                  )}
                </caption>
                <thead>
                  <tr>
                    <th>{t("দিন")}</th>
                    <th>{t("জানা মিনিট")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.daily.map((d) => (
                    <tr key={d.date}>
                      <td>{displayDigits(d.date)}</td>
                      <td>{formatNumber(d.known_minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>{t("দিনভিত্তিক সময়কাল দেখানোর মতো সম্পূর্ণ সময় নেই।")}</p>
            )}
          </Card>
        </>
      )}
    </>
  );
}
