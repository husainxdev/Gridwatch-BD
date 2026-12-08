import { useTranslations } from "./language";
import {
  CommunityConfidence,
  CommunityReportBadge,
  ReportTimeAndArea,
} from "./components/CommunityReports";
import type { CommunitySummary } from "./evidence-types";
import { uiLabel, formatNumber } from "./bangla";
import { Button, SectionHeading, Select, TextInput } from "./components/ui";
import { useEffect, useState } from "react";
import { api, shortTime, type Page, type Report } from "./client";
import toast from "react-hot-toast";
export function PublicationActions({
  kind,
  item,
  reload,
}: {
  kind: "notices" | "schedules";
  item: { id: string; version: number; lifecycle: string };
  reload: () => void;
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="form-stack">
      <span>
        {uiLabel(item.lifecycle, t)}
        {t(" · সংস্করণ ")}
        {formatNumber(item.version)}
      </span>
      <div className="inline-actions">
        {(kind === "notices"
          ? ["publish", "withdraw", "archive"]
          : ["publish", "cancel", "archive"]
        ).map((action) => (
          <Button
            type="button"
            className="btn-sm"
            disabled={busy}
            key={action}
            onClick={async () => {
              if (busy) return;
              const reason =
                action === "publish"
                  ? ""
                  : prompt(
                      t(
                        "কারণ লিখুন (কমপক্ষে ৫ অক্ষর)। ঘোষণা ইতিহাসে থাকবে; ব্যক্তিগত বিভ্রাটের রেকর্ড বদলাবে না।",
                      ),
                    );
              if (
                reason === null ||
                (action !== "publish" && reason.trim().length < 5)
              )
                return;
              if (
                !confirm(
                  action === "publish"
                    ? t("এই ঘোষণা ব্যবহারকারীদের জন্য প্রকাশ করবেন?")
                    : t(
                        "ঘোষণার অবস্থা বদলাবে এবং পরের বার কাজের সময় মেলালে নতুন অবস্থা দেখাবে। নিশ্চিত করবেন?",
                      ),
                )
              )
                return;
              setBusy(true);
              setError("");
              try {
                await api(`/api/admin/${kind}/${item.id}/${action}`, {
                  method: "POST",
                  body: JSON.stringify({ version: item.version, reason }),
                });
                toast.success(t("পরিবর্তন সংরক্ষিত"));
                reload();
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {
              {
                publish: t("প্রকাশ"),
                cancel: t("বাতিল চিহ্নিত"),
                withdraw: t("প্রত্যাহার"),
                archive: t("আর্কাইভ"),
              }[action]
            }
          </Button>
        ))}
      </div>
      {error && <p role="alert">{t(error)}</p>}
    </div>
  );
}
export function ObservationPanel({ areaId }: { areaId: string }) {
  const t = useTranslations();
  const [summary, setSummary] = useState<CommunitySummary | null>(null),
    [reports, setReports] = useState<Report[]>([]),
    [episodes, setEpisodes] = useState<
      {
        id: string;
        started_at: string | null;
        ended_at: string | null;
        duration_seconds: number | null;
        is_open: boolean;
      }[]
    >([]),
    [error, setError] = useState(""),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setSummary(null);
    setError("");
    Promise.all([
      api<Page<Report>>("/api/me/reports", { signal: c.signal }),
      api<{ items: typeof episodes }>("/api/me/episodes", { signal: c.signal }),
      areaId
        ? api<typeof summary>(`/api/reports/summary?location_id=${areaId}`, {
            signal: c.signal,
          })
        : Promise.resolve(null),
    ])
      .then(([r, e, s]) => {
        if (!c.signal.aborted) {
          setReports(r.items);
          setEpisodes(e.items);
          setSummary(s);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [areaId, version]);
  return (
    <section className="section-gap">
      <Button className="btn-sm" onClick={() => setVersion(version + 1)}>
        {t("রিপোর্ট ও ইতিহাস রিফ্রেশ")}
      </Button>
      {error && <p role="alert">{t(error)}</p>}
      <SectionHeading>{t("ব্যবহারকারীর রিপোর্ট")}</SectionHeading>
      <CommunityReportBadge />
      {summary ? (
        <CommunityConfidence summary={summary} />
      ) : (
        <p>{t("এলাকা বাছুন।")}</p>
      )}
      <SectionHeading>{t("আমার রিপোর্ট")}</SectionHeading>
      {reports.length ? (
        reports.map((r) => (
          <p key={r.id}>
            {t(r.kind_label)} · <ReportTimeAndArea report={r} /> ·{" "}
            {t(r.moderation_label)}
          </p>
        ))
      ) : (
        <p>{t("কোনো ব্যক্তিগত রিপোর্ট নেই।")}</p>
      )}
      <SectionHeading>{t("আমার সংযোগের বিভ্রাট ইতিহাস")}</SectionHeading>
      {episodes.map((e) => (
        <p key={e.id}>
          {t("শুরু: ")}
          {e.started_at ? shortTime(e.started_at) : t("অজানা")}
          {t(" → শেষ:")} {e.ended_at ? shortTime(e.ended_at) : t("অজানা")}
          {t(" · সময়কাল:")}{" "}
          {e.duration_seconds === null
            ? t("অজানা")
            : t("{0} মিনিট", formatNumber(e.duration_seconds / 60))}
        </p>
      ))}
    </section>
  );
}

export function ReportReview() {
  const t = useTranslations();
  const [items, setItems] = useState<(Report & { moderation: string })[]>([]),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    api<Page<Report & { moderation: string }>>(
      `/api/admin/reports?page=${page}`,
      { signal: c.signal },
    )
      .then((r) => {
        if (!c.signal.aborted) {
          setItems(r.items);
          setTotal(r.total);
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [page, version]);
  return (
    <details className="section-gap">
      <summary>
        {t("ব্যক্তিগত রিপোর্ট পর্যালোচনা · প্রাথমিক শ্রেণিবিন্যাস")}
      </summary>
      {error && <p role="alert">{t(error)}</p>}
      {items.map((r) => (
        <form
          key={r.id}
          className="record"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            setBusy(true);
            setError("");
            try {
              await api(`/api/admin/reports/${r.id}/moderate`, {
                method: "POST",
                body: JSON.stringify({
                  state: data.get("state"),
                  reason: data.get("reason"),
                  candidate_event_id: data.get("event") || null,
                }),
              });
              toast.success(t("পর্যালোচনা সংরক্ষিত"));
              setVersion(version + 1);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <CommunityReportBadge />
          <p>
            {t(r.kind_label)} · <ReportTimeAndArea report={r} /> ·{" "}
            {uiLabel(r.moderation, t)}
          </p>
          <label>
            {t("পর্যালোচনার সিদ্ধান্ত")}
            <Select name="state" defaultValue={r.moderation}>
              <option value="accepted">
                {t("গৃহীত ব্যক্তিগত পর্যবেক্ষণ")}
              </option>
              <option value="pending">{t("পর্যালোচনাধীন")}</option>
              <option value="rejected">{t("সারাংশ থেকে বাদ")}</option>
            </Select>
          </label>
          <label>
            {t("কারণ")}
            <TextInput name="reason" minLength={5} maxLength={500} required />
          </label>
          <label>
            {t("সংশ্লিষ্ট প্রাথমিক ঘটনার পরিচয় নম্বর (ঐচ্ছিক)")}
            <TextInput name="event" />
          </label>
          <Button className="btn-sm" disabled={busy}>
            {t("পর্যালোচনা সংরক্ষণ")}
          </Button>
        </form>
      ))}
      <Button
        className="btn-sm"
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
      >
        {t("পূর্ববর্তী রিপোর্ট")}
      </Button>
      <Button
        className="btn-sm"
        disabled={page * 20 >= total}
        onClick={() => setPage(page + 1)}
      >
        {t("পরবর্তী রিপোর্ট")}
      </Button>
    </details>
  );
}
