import { usePlaceLabel, useTranslations } from "./language";
import { BanglaDatePicker } from "./components/BanglaDatePicker";
import {
  CommunityReportBadge,
  ReportTimeAndArea,
} from "./components/CommunityReports";
import { formatNumber, uiLabel } from "./bangla";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "./navigation";
import {
  api,
  ApiError,
  bdToIso,
  shortTime,
  type FetchPhase,
  type Page,
} from "./client";
import {
  Card,
  TextInput,
  Select,
  Button,
  SectionHeading,
  ButtonLink,
  RecordCard,
} from "./components/ui";
import toast from "react-hot-toast";

export function useRequest<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<FetchPhase>("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setData(null);
    setError("");
    setLoading(true);
    setPhase("loading");
    api<T>(path, {
      signal: c.signal,
      onPhaseChange: (nextPhase) => {
        if (!c.signal.aborted) setPhase(nextPhase);
      },
    })
      .then((x) => {
        if (!c.signal.aborted) {
          setData(x);
          setPhase("success");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setError(e.message);
          setPhase(e instanceof ApiError ? e.kind : "error_server");
        }
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [path, attempt]);
  return {
    data,
    error,
    loading,
    phase,
    reload: () => setAttempt((n) => n + 1),
  };
}
export function useList<T>(endpoint: string, version = 0, area?: string) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const query = new URLSearchParams(params);
  query.delete("tab");
  if (area !== undefined) {
    if (area) query.set("location_id", area);
    else query.delete("location_id");
  }
  query.set("page_size", "10");
  query.set("v", String(version));
  const list = useRequest<Page<T>>(`${endpoint}?${query}`);
  const update = (name: string, value: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name !== "page") next.delete("page");
      return next;
    });
  useEffect(() => {
    if (list.data && page > 1 && !list.data.items.length)
      update("page", String(Math.max(1, Math.ceil(list.data.total / 10))));
  }, [list.data]); // server-confirmed deletion can empty the last page
  return {
    ...list,
    params,
    update,
    page,
    clear: () =>
      setParams(params.has("tab") ? { tab: params.get("tab")! } : {}),
  };
}
type ListState = {
  params: URLSearchParams;
  update: (key: string, value: string) => void;
  page: number;
  clear: () => void;
  reload?: () => void;
  phase?: FetchPhase;
  error: string;
  loading: boolean;
  data: Page<unknown> | null;
};
export function ListControls({
  list,
  statuses = [],
  location = false,
  office = false,
  category = false,
  dates = true,
  sorting = true,
  kinds = [],
}: {
  list: ListState;
  statuses?: string[];
  location?: boolean;
  office?: boolean;
  category?: boolean;
  dates?: boolean;
  sorting?: boolean;
  kinds?: string[];
}) {
  const t = useTranslations();
  const query = list.params.get("search") || "";
  const [search, setSearch] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    setSearch(query);
    if (timer.current) clearTimeout(timer.current);
  }, [query]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <section className="list-controls" aria-label={t("তালিকার ফিল্টার")}>
      <div className="toolbar">
        <label>
          {t("খুঁজুন")}
          <TextInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (timer.current) clearTimeout(timer.current);
              const value = e.target.value;
              timer.current = setTimeout(
                () => list.update("search", value),
                300,
              );
            }}
          />
        </label>
        {!!statuses.length && (
          <label>
            {t("অবস্থা")}
            <Select
              value={list.params.get("status") || ""}
              onChange={(e) => list.update("status", e.target.value)}
            >
              <option value="">{t("সব")}</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {uiLabel(s, t)}
                </option>
              ))}
            </Select>
          </label>
        )}
        {sorting && (
          <label>
            {t("ক্রম")}
            <Select
              value={list.params.get("sort") || "newest"}
              onChange={(e) => list.update("sort", e.target.value)}
            >
              <option value="newest">{t("নতুন আগে")}</option>
              <option value="oldest">{t("পুরোনো আগে")}</option>
              <option value="name">{t("নাম")}</option>
              <option value="time">{t("পর্যবেক্ষণ / শুরুর সময়")}</option>
            </Select>
          </label>
        )}
      </div>
      <details>
        <summary>{t("আরও ফিল্টার")}</summary>
        <div className="toolbar">
          {!!kinds.length && (
            <label>
              {t("ধরন")}
              <Select
                value={list.params.get("kind") || ""}
                onChange={(e) => list.update("kind", e.target.value)}
              >
                <option value="">{t("সব")}</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {uiLabel(k, t)}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {location && (
            <label>
              {t("এলাকার পরিচয় নম্বর")}
              <TextInput
                value={list.params.get("location_id") || ""}
                onChange={(e) => list.update("location_id", e.target.value)}
              />
            </label>
          )}
          {office && (
            <label>
              {t("প্রকাশক / অফিস")}
              <TextInput
                value={list.params.get("office") || ""}
                onChange={(e) => list.update("office", e.target.value)}
              />
            </label>
          )}
          {category && (
            <label>
              {t("বিভাগ")}
              <TextInput
                value={list.params.get("category") || ""}
                onChange={(e) => list.update("category", e.target.value)}
              />
            </label>
          )}
          {dates &&
            ["start", "end"].map((k) => (
              <BanglaDatePicker
                key={k}
                label={k === "start" ? t("থেকে") : t("এর আগে")}
                dateOnly
                value={(list.params.get(k) || "").slice(0, 10)}
                onChange={(value) => {
                  if (!value || /^\d{4}-\d{2}-\d{2}$/.test(value))
                    list.update(k, value ? value + "T00:00:00+06:00" : "");
                }}
              />
            ))}
        </div>
      </details>
      <p className="hint">
        {t("সক্রিয় ফিল্টার:")}{" "}
        {Array.from(list.params.entries())
          .filter(([k]) => !["tab", "page", "v"].includes(k))
          .map(([k, v]) => `${uiLabel(k, t)}: ${uiLabel(v, t)}`)
          .join(" · ") || t("নেই")}
      </p>
      <Button className="btn-sm" onClick={list.clear}>
        {t("ফিল্টার মুছুন")}
      </Button>
      {list.loading && (
        <p role="status">
          {list.phase === "waking_backend"
            ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
            : t("লোড হচ্ছে…")}
        </p>
      )}
      {list.error && (
        <div role="alert">
          <p>{t(list.error)}</p>
          {list.reload && (
            <Button className="btn-sm" type="button" onClick={list.reload}>
              {t("আবার চেষ্টা করুন")}
            </Button>
          )}
        </div>
      )}
      {list.data && (
        <div className="pager">
          <span>
            {t("মোট ")}
            {formatNumber(list.data.total)}
            {t(" · পৃষ্ঠা")} {formatNumber(list.page)}
          </span>
          <Button
            className="btn-sm"
            disabled={list.page <= 1}
            onClick={() => list.update("page", String(list.page - 1))}
          >
            {t("পূর্ববর্তী")}
          </Button>
          <Button
            className="btn-sm"
            disabled={list.page * 10 >= list.data.total}
            onClick={() => list.update("page", String(list.page + 1))}
          >
            {t("পরবর্তী")}
          </Button>
        </div>
      )}
      {list.data?.total === 0 && <p>{t("এই ফিল্টারে কোনো রেকর্ড নেই।")}</p>}
    </section>
  );
}
export function AdminOverview() {
  const t = useTranslations();
  const result = useRequest<Record<string, number>>("/api/admin/overview");
  const cards = [
    [
      "draft_notices",
      t("খসড়া নোটিশ"),
      "notices",
      "draft",
      t("ডেমো বাদে সব খসড়া; যাচাই ও প্রকাশের অপেক্ষায়।"),
    ],
    [
      "upcoming_schedules",
      t("আসন্ন ঘোষিত সময়সূচি"),
      "schedules",
      "published",
      t("যাচাইকৃত প্রকাশিত নোটিশের সক্রিয় সময়সূচি, শুরু এখন বা পরে।"),
    ],
    [
      "pending_reports",
      t("পর্যালোচনাধীন রিপোর্ট"),
      "reports",
      "pending",
      t("ব্যক্তিগত পর্যবেক্ষণ; নিশ্চিত এলাকার বিভ্রাট নয়।"),
    ],
    [
      "unrestored_events",
      t("পুনরুদ্ধারের তথ্যবিহীন ঘটনা"),
      "events",
      "open",
      t("প্রমাণসহ রেকর্ড, ফেরার আলাদা প্রমাণ নেই। সম্ভাব্য ঘটনার তালিকা নেই।"),
    ],
  ];
  return (
    <>
      <section className="management-summary">
        <SectionHeading>{t("কাজের সারাংশ")}</SectionHeading>
        {result.error && <p role="alert">{t(result.error)}</p>}
        <div className="overview-grid">
          {cards.map(([key, title, tab, status]) => (
            <Card key={key} title={title}>
              <strong>
                {result.data?.[key] != null
                  ? formatNumber(result.data[key])
                  : t("এখনো তথ্য নেই")}
              </strong>

              <ButtonLink
                to={`/admin?tab=${tab}&status=${status}${key === "upcoming_schedules" ? `&start=${encodeURIComponent(new Date().toISOString())}` : ""}`}
              >
                {t("তালিকা দেখুন")}
              </ButtonLink>
            </Card>
          ))}
        </div>
        <details className="metric-notes">
          <summary>{t("হিসাবের ব্যাখ্যা")}</summary>
          {cards.map(([key, title, , , description]) => (
            <p key={key}>
              <strong>{title}</strong> · {description}
            </p>
          ))}
        </details>
      </section>
    </>
  );
}

type AccountRow = {
  id: string;
  display_name: string;
  email: string;
  role: "admin" | "user";
  is_active: boolean;
};
export function AccountDirectory() {
  const t = useTranslations();
  const [page, setPage] = useState(1);
  const { data, loading, error } = useRequest<Page<AccountRow>>(
    "/api/admin/users?page_size=10&page=" + page,
  );
  return (
    <Card className="account-directory" title={t("ব্যবহারকারীর তালিকা")}>
      {loading && <p role="status">{t("তালিকা আসছে…")}</p>}
      {error && <p role="alert">{t("তালিকা আনা যায়নি। আবার চেষ্টা করুন।")}</p>}
      {data && (
        <>
          {data.items.length ? (
            <div
              className="directory-scroll"
              tabIndex={0}
              role="region"
              aria-label={t("ব্যবহারকারীর তালিকা")}
            >
              <table>
                <thead>
                  <tr>
                    {["নাম", "ইমেইল", "ভূমিকা", "অবস্থা"].map((label) => (
                      <th scope="col" key={label}>
                        {t(label)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{row.display_name}</th>
                      <td>{row.email}</td>
                      <td>
                        <span className="role-label" data-role={row.role}>
                          {t(row.role === "admin" ? "অ্যাডমিন" : "ব্যবহারকারী")}
                        </span>
                      </td>
                      <td>
                        <span
                          className="account-state"
                          data-active={row.is_active}
                        >
                          {t(row.is_active ? "সক্রিয়" : "নিষ্ক্রিয়")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>{t("এখনো তথ্য নেই")}</p>
          )}
          {data.total > 10 && (
            <div className="pager">
              <Button disabled={page === 1} onClick={() => setPage(page - 1)}>
                {t("পূর্ববর্তী")}
              </Button>
              <span>{formatNumber(page)}</span>
              <Button
                disabled={page * 10 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                {t("পরবর্তী")}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
export function AuditTrail({ entity, id }: { entity: string; id: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {entity === "schedules"
          ? t("সময়সূচির পরিবর্তনের ইতিহাস")
          : t("পরিবর্তনের ইতিহাস")}
      </summary>
      {open && <AuditRows entity={entity} id={id} />}
    </details>
  );
}
function AuditRows({ entity, id }: { entity: string; id: string }) {
  const t = useTranslations();
  const result = useRequest<
    Page<{
      id: string;
      actor_id: string;
      actor_name?: string | null;
      action: string;
      entity_type: string;
      created_at: string;
      snapshot: unknown;
    }>
  >(`/api/admin/list/audit?search=${id}&page_size=100&sort=oldest`);
  return (
    <>
      {result.error && <p role="alert">{t(result.error)}</p>}
      {result.data?.items
        .filter((x) => x.entity_type === entity)
        .map((x) => (
          <RecordCard key={x.id}>
            <span>
              {shortTime(x.created_at)} · {uiLabel(x.action, t)}
              {t(" · পরিবর্তনকারী")} {x.actor_name ?? x.actor_id}
            </span>
            <pre className="audit-json">
              {JSON.stringify(x.snapshot, null, 2)}
            </pre>
          </RecordCard>
        ))}
      {result.data && result.data.total > 100 && (
        <Link to={`/admin?tab=audit&search=${id}`}>
          {t("সমস্ত পরিবর্তনের পৃষ্ঠাভিত্তিক তালিকা")}
        </Link>
      )}
    </>
  );
}
export function AdminAudit() {
  const t = useTranslations();
  const list = useList<{
    id: string;
    entity_type: string;
    entity_id: string;
    action: string;
    created_at: string;
    snapshot: unknown;
  }>("/api/admin/list/audit");
  return (
    <Card title={t("অ্যাডমিন পরিবর্তনের ইতিহাস")}>
      <ListControls list={list} />
      <div className="audit-table">
        <table className="table">
          <caption>{t("পরিবর্তন ও সংরক্ষিত প্রমাণ · কেবল অ্যাডমিন")}</caption>
          <thead>
            <tr>
              <th>{t("রেকর্ড")}</th>
              <th>{t("কাজ")}</th>
              <th>{t("সময়")}</th>
              <th>{t("বিবরণ")}</th>
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((x) => (
              <tr key={x.id}>
                <td>
                  {uiLabel(x.entity_type, t)}
                  <br />
                  {x.entity_id}
                </td>
                <td>{uiLabel(x.action, t)}</td>
                <td>{shortTime(x.created_at)}</td>
                <td>
                  <details>
                    <summary>{t("বিস্তারিত")}</summary>
                    <pre className="audit-json">
                      {JSON.stringify(x.snapshot, null, 2)}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
export function OfficeDirectory() {
  const t = useTranslations();
  const list = useList<{ publisher: string; notices: number }>(
    "/api/admin/offices",
  );
  return (
    <Card title={t("নোটিশে উল্লিখিত প্রকাশক")}>
      <p>
        {t(
          "এখানে নোটিশে লেখা প্রকাশকের নাম রয়েছে। এটি যাচাইকৃত বিদ্যুৎ অফিসের নিবন্ধন তালিকা নয়। উৎস-পর্যালোচিত অফিস ও বিতরণ লাইনের আওতা নিবন্ধন পাতায় পরিচালিত হয়। প্রশাসনিক সীমানা থেকে বিদ্যুৎ বিতরণ লাইন নির্ধারণ করা হয় না।",
        )}
      </p>
      <ListControls list={list} dates={false} sorting={false} />
      {list.data?.items.map((x) => (
        <RecordCard key={x.publisher}>
          <strong>{x.publisher}</strong>
          <span>
            {formatNumber(x.notices)}
            {t("টি নোটিশ")}
          </span>
          <Link
            to={`/admin?tab=notices&office=${encodeURIComponent(x.publisher)}`}
          >
            {t("উৎসসহ নোটিশ দেখুন")}
          </Link>
        </RecordCard>
      ))}
    </Card>
  );
}
type Review = {
  id: string;
  version: number;
  kind: string;
  observed_at: string;
  created_at: string;
  location_name: string;
  age_minutes: number;
  location_id: string;
  episode_id: string | null;
  candidate_event_id: string | null;
  moderation: string;
  note: string;
};
export function ModerationWorkspace() {
  const t = useTranslations();
  const [version, setVersion] = useState(0);
  const list = useList<Review>("/api/admin/list/reports", version);
  return (
    <Card title={t("ব্যক্তিগত রিপোর্ট পর্যালোচনা")}>
      <p>
        {t(
          "গৃহীত কমিউনিটি রিপোর্ট সরকারি নিশ্চিত বিভ্রাট নয়। পর্যালোচনায় মূল পর্যবেক্ষণের সময় বদলায় না।",
        )}
      </p>
      <ListControls
        list={list}
        statuses={["pending", "accepted", "rejected"]}
        kinds={["power_off", "still_off", "power_back"]}
        location
      />
      {list.data?.items.map((r) => (
        <ReviewForm
          key={r.id + ":" + r.version}
          report={r}
          reload={() => setVersion((v) => v + 1)}
        />
      ))}
    </Card>
  );
}
function ReviewForm({
  report: r,
  reload,
}: {
  report: Review;
  reload: () => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="record form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        if (
          !confirm(
            t(
              "এই পর্যালোচনা ব্যক্তিগত ইতিহাস পুনর্গণনা করবে। মূল পর্যবেক্ষণ সংরক্ষিত থাকবে। এগোবেন?",
            ),
          )
        )
          return;
        setBusy(true);
        setError("");
        try {
          await api(`/api/admin/reports/${r.id}/moderate`, {
            method: "POST",
            body: JSON.stringify({
              version: r.version,
              state: data.get("state"),
              reason: data.get("reason"),
              candidate_event_id: data.get("event") || null,
            }),
          });
          toast.success(t("পর্যালোচনা সংরক্ষিত"));
          reload();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <strong>
        {placeLabel(r.location_name)} · {uiLabel(r.kind, t)} ·{" "}
        {uiLabel(r.moderation, t)}
      </strong>
      <CommunityReportBadge />
      <span>
        {t("পর্যবেক্ষণ: ")}
        <ReportTimeAndArea report={r} />
        {t(" · জমা:")} {shortTime(r.created_at)}
      </span>
      <p>{r.note}</p>
      <ReportContext id={r.id} />
      <label>
        {t("পর্যালোচনার সিদ্ধান্ত")}
        <Select name="state" defaultValue={r.moderation}>
          <option value="accepted">{t("গৃহীত ব্যক্তিগত পর্যবেক্ষণ")}</option>
          <option value="pending">{t("আরও পর্যালোচনা")}</option>
          <option value="rejected">{t("সারাংশ থেকে বাদ")}</option>
        </Select>
      </label>
      <label>
        {t("কারণ")}
        <TextInput name="reason" minLength={5} maxLength={500} required />
      </label>
      <label>
        {t("সংশ্লিষ্ট ঘটনার পরিচয় নম্বর · খালি রাখলে সংযোগ সরবে")}
        <TextInput name="event" defaultValue={r.candidate_event_id || ""} />
      </label>
      <Button disabled={busy}>{t("পর্যালোচনা সংরক্ষণ")}</Button>
      {error && <p role="alert">{t(error)}</p>}
      <AuditTrail entity="reports" id={r.id} />
    </form>
  );
}
function ReportContext({ id }: { id: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("সংশ্লিষ্ট বিভ্রাট ও ঘোষণা")}</summary>
      {open && <ReportContextContent id={id} />}
    </details>
  );
}
function ReportContextContent({ id }: { id: string }) {
  const t = useTranslations();
  const r = useRequest<{
    episode: {
      id: string;
      started_at: string | null;
      ended_at: string | null;
    } | null;
    schedules: {
      id: string;
      title: string;
      source_url: string;
      status: string;
      lifecycle: string;
    }[];
  }>(`/api/admin/reports/${id}/context`);
  return (
    <>
      {r.error && <p role="alert">{t(r.error)}</p>}
      <p>
        {t("বিভ্রাটের রেকর্ড: ")}
        {r.data?.episode?.id || t("নেই")}
      </p>
      <p>
        {r.data?.episode?.started_at
          ? shortTime(r.data.episode.started_at)
          : t("শুরু অজানা")}{" "}
        →{" "}
        {r.data?.episode?.ended_at
          ? shortTime(r.data.episode.ended_at)
          : t("শেষ অজানা")}
      </p>
      {r.data?.schedules.map((s) => (
        <p key={s.id}>
          <a href={s.source_url} target="_blank" rel="noreferrer">
            {s.title}
          </a>{" "}
          · {uiLabel(s.status, t)} · {uiLabel(s.lifecycle, t)}
        </p>
      ))}
      <p>{t("সময় ও এলাকার মিল; কারণের প্রমাণ নয়। সর্বোচ্চ ২০টি ঘোষণা।")}</p>
    </>
  );
}
export function PrivatePanel({ children }: { children: ReactNode }) {
  return <div className="form-stack">{children}</div>;
}
export { bdToIso };

export function NoticeSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations();
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  const result = useRequest<Page<{ id: string; title: string }>>(
    `/api/admin/list/notices?status=published&search=${encodeURIComponent(query)}&page=${page}&page_size=10`,
  );
  return (
    <div className="form-stack">
      <label>
        {t("প্রকাশিত নোটিশ খুঁজুন")}
        <TextInput
          type="search"

          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <label>
        {t("যাচাইকৃত প্রকাশিত নোটিশ")}
        <Select
          name="notice_id"
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{t("বাছুন")}</option>
          {value && !result.data?.items.some((x) => x.id === value) && (
            <option value={value}>
              {t("বর্তমান নির্বাচন · ")}
              {value}
            </option>
          )}
          {result.data?.items.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </Select>
      </label>
      {result.error && <p role="alert">{t(result.error)}</p>}
      <div className="pager">
        <Button
          type="button"
          className="btn-sm"
          disabled={page === 1}
          onClick={() => setPage((p) => p - 1)}
        >
          {t("আগের নোটিশ")}
        </Button>
        <span>
          {formatNumber(result.data?.total)}
          {t("টি নোটিশ")}
        </span>
        <Button
          type="button"
          className="btn-sm"
          disabled={!result.data || page * 10 >= result.data.total}
          onClick={() => setPage((p) => p + 1)}
        >
          {t("পরের নোটিশ")}
        </Button>
      </div>
    </div>
  );
}
