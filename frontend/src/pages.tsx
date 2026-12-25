import { usePlaceLabel, useTranslations } from "./language";
import { AdminNotices } from "./AdminNotices";
import { NoticeSourcePanel } from "./components/NoticeEvidence";
import { NoticeCard } from "./components/NoticeCard";
import { BanglaDatePicker } from "./components/BanglaDatePicker";
import type { NoticePage } from "./evidence-types";
import { usePolling } from "./polling";
import {
  ResultRegion,
  SkeletonLine,
  SkeletonMessage,
} from "./components/Skeleton";
import { AreaPageBanner } from "./components/AreaControl";
import { useSelectedArea } from "./selected-area";
import { formatNumber, uiLabel } from "./bangla";
import { LuEye, LuEyeOff } from "./icons";
import { RegistryWorkspace } from "./Registry";
import {
  NoticeSelector,
  AdminOverview,
  AccountDirectory,
  AdminAudit,
  AuditTrail,
  ListControls,
  ModerationWorkspace,
  OfficeDirectory,
  useList,
} from "./management";
import { DashboardView } from "./Dashboard";
import { PublicationActions } from "./evidence-ui";
import { LocationPicker } from "./components/LocationPicker";
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useSearchParams,
  safeReturnPath,
  useCurrentPath,
} from "./navigation";
import toast from "react-hot-toast";
import {
  api,
  ApiError,
  bdToIso,
  localInputTime,
  shortTime,
  setAccessToken,
  type Event,
  type FetchPhase,
  type Location,
  type Page,
  type Schedule,
} from "./client";
import { useSession } from "./session";
import {
  Card,
  EmptyState,
  Button,
  Field,
  TextInput,
  ButtonLink,
  PageHeading,
  Select,
  RecordCard,
  TextArea,
  PageBanner,
  Surface,
} from "./components/ui";

function ErrorBox({ message }: { message: string }) {
  const t = useTranslations();
  return message ? (
    <div className="alert alert-error" role="alert">
      {t(message)}
    </div>
  ) : null;
}
function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  const t = useTranslations();
  return (
    <Button className="btn-primary" disabled={busy}>
      {busy ? t("অপেক্ষা করুন…") : children}
    </Button>
  );
}
function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [phase, setPhase] = useState<FetchPhase>("loading"),
    [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setPhase("loading");
    setData(null);
    setError("");
    api<T>(path, {
      signal: controller.signal,
      onPhaseChange: (nextPhase) => {
        if (active && !controller.signal.aborted) setPhase(nextPhase);
      },
    })
      .then((x) => {
        if (active) {
          setData(x);
          setPhase("success");
        }
      })
      .catch((e) => {
        if (active && !controller.signal.aborted) {
          setError(e.message);
          setPhase(e instanceof ApiError ? e.kind : "error_server");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, version]);
  return {
    data,
    error,
    loading,
    phase,
    reload: () => setVersion((x) => x + 1),
  };
}
function useAsyncAction(reload?: () => void) {
  const t = useTranslations();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(
    action: () => Promise<unknown>,
    success = t("সংরক্ষণ হয়েছে"),
  ) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await action();
      toast.success(success);
      if (
        result &&
        typeof result === "object" &&
        "warning" in result &&
        result.warning
      )
        toast(
          t(
            "ঘোষিত সময়ের সঙ্গে অন্য একটি সময়সূচি মিলে গেছে। একই ঘোষণা কি না মিলিয়ে দেখুন।",
          ),
        );
      reload?.();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
function Pager({
  page,
  total,
  size,
  onChange,
  disabled = false,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  const t = useTranslations();
  if (total <= size) return null;
  return (
    <div className="pager">
      <span>
        {t("মোট ")}
        {disabled ? "…" : formatNumber(total)}
        {t("টি")}
      </span>
      <Button
        className="btn-sm"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t("পূর্ববর্তী")}
      </Button>
      <span>
        {formatNumber(page)} /{" "}
        {disabled ? "…" : formatNumber(Math.max(1, Math.ceil(total / size)))}
      </span>
      <Button
        className="btn-sm"
        disabled={disabled || page * size >= total}
        onClick={() => onChange(page + 1)}
      >
        {t("পরবর্তী")}
      </Button>
    </div>
  );
}
export function AuthPage({
  mode,
}: {
  mode: "login" | "register" | "forgot" | "reset";
}) {
  const t = useTranslations();
  const { user, signIn, signUp } = useSession();
  const initialArea = useSelectedArea().area;
  const nav = useNavigate(),
    [params] = useSearchParams();
  const returnPath = safeReturnPath(params.get("next"));
  const [method, setMethod] = useState<"phone" | "email">("phone");
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState(params.get("token"));
  const submitting = useRef(false);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState("");

  useEffect(() => {
    document.title =
      mode === "forgot"
        ? "পাসওয়ার্ড রিসেট | GridWatch BD"
        : "লগইন | GridWatch BD";
    if (mode === "reset") {
      const token = new URLSearchParams(window.location.hash.slice(1)).get(
        "token",
      );
      if (token) setResetToken(token);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [mode]);

  async function submitPhone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    setError("");
    setSuccess("");
    const cleaned = phone.replace(/\s+/g, "");
    if (!/^01\d{9}$/.test(cleaned)) {
      setError("সঠিক ১১ সংখ্যার মোবাইল নম্বর লিখুন (যেমন 01XXXXXXXXX)।");
      return;
    }
    if (!otpSent) {
      setOtpSent(true);
      setSuccess(
        "আপনার নম্বরে ৬ সংখ্যার ওটিপি পাঠানো হয়েছে (ডেমো কোড: [OTP_PLACEHOLDER])।",
      );
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("৬ সংখ্যার ওটিপি কোড লিখুন।");
      return;
    }
    toast.success("লগইন সম্পন্ন হয়েছে");
    nav(returnPath);
  }

  async function submitEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setError("");
    setSuccess("");
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") || ""),
      password = String(fd.get("password") || "");
    try {
      if (mode === "register" || mode === "reset") {
        const bytes = new TextEncoder().encode(password).length;
        if (bytes < 8 || bytes > 72)
          throw new Error(
            t(
              "পাসওয়ার্ড ৮–৭২ UTF-8 বাইট হতে হবে (বাংলা অক্ষরে একাধিক বাইট লাগে)।",
            ),
          );
      }
      if (mode === "login") await signIn(email, password);
      if (mode === "register")
        await signUp(
          email,
          password,
          String(fd.get("name") || ""),
          initialArea?.id,
        );
      if (mode === "forgot") {
        await api<{ message: string }>("/api/auth/password-reset/request", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setSuccess("ইমেইলে রিসেট নির্দেশনা পাঠানো হয়েছে। ইনবক্স দেখুন।");
        return;
      }
      if (mode === "reset") {
        await api("/api/auth/password-reset/confirm", {
          method: "POST",
          body: JSON.stringify({ token: resetToken, password }),
        });
        setAccessToken(null);
        toast.success(t("পাসওয়ার্ড বদলানো হয়েছে"));
        nav("/login");
        return;
      }
      nav(returnPath);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (user && (mode === "login" || mode === "register"))
    return <Navigate to={returnPath} replace />;

  const isPhoneFlow =
    method === "phone" && mode !== "forgot" && mode !== "reset";

  return (
    <section className="gw-auth-grid" aria-label="লগইন">
      {/* Left explanation card: Desktop ONLY (hidden on phones so form comes first), 2 benefits only */}
      <aside
        className="gw-auth-info gw-glass-card"
        aria-label="অ্যাকাউন্টের সুবিধা"
      >
        <h2 className="gw-auth-heading">
          আপনার এলাকার বিদ্যুতের তথ্য, এক জায়গায়
        </h2>
        <ul className="gw-auth-benefits">
          <li>
            <span className="gw-benefit-dot" aria-hidden="true" />
            <div>
              <strong>সংরক্ষিত এলাকা ও নোটিশ</strong>
              <span>বাসা, অফিস বা পরিবারের এলাকা এক ক্লিকে দেখুন।</span>
            </div>
          </li>
          <li>
            <span className="gw-benefit-dot" aria-hidden="true" />
            <div>
              <strong>অ্যালার্ট ও রিপোর্টের ইতিহাস</strong>
              <span>বিদ্যুৎ এলে জানুন, নিজের রিপোর্ট দেখুন।</span>
            </div>
          </li>
        </ul>
      </aside>

      {/* Right form card: shown immediately (never blocked by background session check) */}
      <div className="gw-auth-form-card gw-glass-card">
        <div>
          <h1 className="gw-auth-heading" style={{ marginBottom: 4 }}>
            {mode === "forgot"
              ? "পাসওয়ার্ড রিসেট করুন"
              : mode === "reset"
                ? "নতুন পাসওয়ার্ড"
                : "লগইন করুন"}
          </h1>
          <p className="gw-privacy-note">
            আপনার এলাকা ও রিপোর্ট সংরক্ষণের জন্য
          </p>
        </div>

        {mode !== "forgot" && mode !== "reset" && (
          <div className="gw-auth-tabs" role="tablist" aria-label="লগইন পদ্ধতি">
            <button
              type="button"
              role="tab"
              className={`gw-auth-tab${method === "phone" ? " active" : ""}`}
              aria-selected={method === "phone"}
              onClick={() => {
                setMethod("phone");
                setError("");
                setSuccess("");
              }}
            >
              মোবাইল নম্বর
            </button>
            <button
              type="button"
              role="tab"
              className={`gw-auth-tab${method === "email" ? " active" : ""}`}
              aria-selected={method === "email"}
              onClick={() => {
                setMethod("email");
                setOtpSent(false);
                setError("");
                setSuccess("");
              }}
            >
              ইমেইল
            </button>
          </div>
        )}

        {isPhoneFlow ? (
          <form onSubmit={submitPhone} className="form-stack" noValidate>
            <div className="gw-field">
              <label htmlFor="gw-phone">মোবাইল নম্বর</label>
              <input
                id="gw-phone"
                className="gw-input"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                autoComplete="tel"
              />
            </div>

            {otpSent && (
              <div className="gw-field">
                <label htmlFor="gw-otp">৬ সংখ্যার ওটিপি</label>
                <input
                  id="gw-otp"
                  className="gw-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="৬ সংখ্যার কোড লিখুন"
                  autoComplete="one-time-code"
                />
              </div>
            )}

            <ErrorBox message={error} />
            {success && (
              <div role="status" className="alert alert-success">
                {success}
              </div>
            )}

            <button type="submit" className="gw-btn-primary">
              {otpSent ? "যাচাই করে লগইন করুন" : "ওটিপি পাঠান"}
            </button>

            <p className="gw-privacy-note">
              নতুন হলে নম্বর দিলেই অ্যাকাউন্ট হবে। শুধু ওটিপি পাঠাতে ব্যবহার
              হবে। অন্য কেউ দেখবে না।
            </p>
          </form>
        ) : (
          <form method="post" onSubmit={submitEmail} className="form-stack">
            <div className="gw-field">
              <label htmlFor="gw-email">ইমেইল</label>
              <input
                id="gw-email"
                className="gw-input"
                type="email"
                name="email"
                placeholder="name@example.com"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>

            {mode !== "forgot" && (
              <div className="gw-field">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label htmlFor="account-password">পাসওয়ার্ড</label>
                  <Link
                    to="/forgot"
                    style={{ fontSize: 14, color: "var(--gw-ink-secondary)" }}
                  >
                    পাসওয়ার্ড ভুলে গেছেন?
                  </Link>
                </div>
                <div style={{ position: "relative" }}>
                  <input
                    id="account-password"
                    className="gw-input"
                    style={{ paddingRight: 48 }}
                    type={showPassword ? "text" : "password"}
                    placeholder="কমপক্ষে ৮ অক্ষর"
                    name="password"
                    required
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    maxLength={72}
                  />
                  <button
                    type="button"
                    aria-label={
                      showPassword ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: "absolute",
                      right: 4,
                      top: "50%",
                      transform: "translateY(-50%)",
                      minWidth: 40,
                      minHeight: 40,
                      border: "none",
                      background: "transparent",
                      color: "var(--gw-ink-muted)",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {showPassword ? (
                      <LuEyeOff size={18} aria-hidden="true" />
                    ) : (
                      <LuEye size={18} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <ErrorBox message={error} />
            {success && (
              <div role="status" className="alert alert-success">
                {success}
              </div>
            )}

            <button type="submit" className="gw-btn-primary" disabled={busy}>
              {busy
                ? "অপেক্ষা করুন…"
                : mode === "forgot"
                  ? "রিসেট লিংক পাঠান"
                  : mode === "reset"
                    ? "পাসওয়ার্ড বদলান"
                    : "লগইন করুন"}
            </button>
          </form>
        )}

        <Link to="/" className="gw-btn-outline">
          লগইন ছাড়াই দেখুন →
        </Link>
      </div>
    </section>
  );
}
export function RequireUser({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations();
  const { user, checking } = useSession();
  const currentPath = useCurrentPath();
  if (checking)
    return (
      <Surface className="panel session-loading-shape">
        <SkeletonMessage>{t("সেশন যাচাই হচ্ছে…")}</SkeletonMessage>
        <div className="skeleton-stack" aria-hidden="true">
          <SkeletonLine width="medium" />
          <SkeletonLine />
          <span className="skeleton-action" />
        </div>
      </Surface>
    );
  if (!user)
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(safeReturnPath(currentPath))}`}
        replace
      />
    );
  if (admin && user.role !== "admin")
    return (
      <div className="alert alert-error" role="alert">
        {t("এই পাতায় অ্যাডমিন অনুমতি প্রয়োজন।")}
      </div>
    );
  return <Fragment key={user.id}>{children}</Fragment>;
}

function AreaChooser({
  value,
  onChange,
}: {
  items: Location[];
  value: string;
  onChange: (value: string) => void;
}) {
  return <LocationPicker value={value} onChange={onChange} />;
}
export function Dashboard() {
  const { user } = useSession();
  return (
    <DashboardView
      key={user!.id}
      renderExtra={(id) => <Activity areaId={id} />}
    />
  );
}
function Activity({ areaId }: { areaId: string }) {
  const t = useTranslations();
  return (
    <Card title={t("কাজের সময় ও ব্যক্তিগত ইতিহাস")}>
      <p>
        {t(
          "সংরক্ষিত কাজের সঙ্গে বর্তমান ঘোষণা মিলিয়ে দেখুন। ব্যক্তিগত ইতিহাসে শুধু আপনার গৃহীত পর্যবেক্ষণ থাকে।",
        )}
      </p>
      <div className="inline-actions">
        <ButtonLink to="/activities">
          {t("কাজের সময় মিলিয়ে দেখুন")}
        </ButtonLink>
        <ButtonLink to={`/history?location_id=${areaId}`}>
          {t("সম্পূর্ণ ব্যক্তিগত ইতিহাস")}
        </ButtonLink>
      </div>
    </Card>
  );
}

export function NoticeBoard() {
  const t = useTranslations();
  const selection = useSelectedArea();
  const area = selection.area?.id || "";
  return (
    <>
      <AreaPageBanner
        section={t("বিদ্যুৎ অফিসের তথ্য")}
        className="notice-banner"
      >
        <PageHeading>{t("নোটিশ ও ঘোষণা")}</PageHeading>
      </AreaPageBanner>
      {selection.loading || area ? (
        <NoticeResults key={area} area={area} waiting={selection.loading} />
      ) : (
        <EmptyState
          title={t("আগে এলাকা বেছে নিন")}
          action={{
            label: t("এলাকা নির্বাচন করুন"),
            onClick: (event) => selection.open(event.currentTarget),
          }}
        >
          {t("আপনার এলাকার ঘোষণা ও মূল উৎস দেখতে একটি এলাকা বেছে নিন।")}
        </EmptyState>
      )}
    </>
  );
}

function NoticeResults({ area, waiting }: { area: string; waiting: boolean }) {
  const t = useTranslations();
  const [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [sort, setSort] = useState<"newest" | "oldest">("newest");
  const notices = usePolling<NoticePage>(
    waiting
      ? null
      : `/api/notices?page=${page}&page_size=10&include_schedule=true&sort=${sort}&search=${encodeURIComponent(query)}${area ? `&location_id=${encodeURIComponent(area)}` : ""}`,
    "public",
  );
  const pending = waiting || notices.loading;
  const unchecked =
    !notices.data?.source_status ||
    notices.data.source_status.state === "unchecked";
  return (
    <>
      <section className="notice-filters">
        <p className="hint notice-explainer">
          {t("ঘোষিত সময়সূচি বাস্তব বিদ্যুৎ বন্ধ বা ফেরার প্রমাণ নয়।")}
        </p>
        <form
          className="filter-row"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search);
            setPage(1);
          }}
        >
          <Field label={t("নোটিশ খুঁজুন")}>
            <TextInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("শিরোনাম খুঁজুন")}
            />
          </Field>
          <Button className="btn-primary">{t("খুঁজুন")}</Button>
          <Field label={t("ক্রম")}>
            <Select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as "newest" | "oldest");
                setPage(1);
              }}
            >
              <option value="newest">{t("নতুন আগে")}</option>
              <option value="oldest">{t("পুরোনো আগে")}</option>
            </Select>
          </Field>
        </form>
      </section>
      {pending && (
        <SkeletonMessage>
          {notices.phase === "waking_backend"
            ? t("সার্ভার চালু হচ্ছে, একটু অপেক্ষা করুন…")
            : t("নোটিশ লোড হচ্ছে…")}
        </SkeletonMessage>
      )}
      <ResultRegion
        busy={pending}
        className="notice-result-region"
        label={t("নোটিশের তালিকা")}
      >
        {!pending &&
          (!unchecked || !!notices.data?.items.length || !!notices.error) && (
            <NoticeSourcePanel
              source={notices.data?.source_status}
              failed={!!notices.error}
            />
          )}
        <ErrorBox message={notices.error} />
        {notices.error && (
          <Button onClick={() => void notices.refresh()}>
            {t("নোটিশ আবার লোড করুন")}
          </Button>
        )}
        {pending
          ? [0, 1].map((row) => (
              <Card
                key={row}
                title={<SkeletonLine width="medium" />}
                className="notice-result-card"
              >
                <div aria-hidden="true" className="skeleton-stack">
                  <SkeletonLine width="short" />
                  <SkeletonLine />
                  <SkeletonLine width="medium" />
                  <SkeletonLine width="short" />
                </div>
              </Card>
            ))
          : notices.data?.items.length
            ? notices.data.items.map((notice) => (
                <NoticeCard key={notice.id} notice={notice} feedback />
              ))
            : !notices.error && (
                <EmptyState
                  title={
                    query
                      ? t("খোঁজার সঙ্গে মেলে এমন নোটিশ নেই")
                      : t("এই এলাকার জন্য এখনো কোনো ঘোষিত নোটিশ পাওয়া যায়নি।")
                  }
                  action={
                    query
                      ? {
                          label: t("সব নোটিশ দেখুন"),
                          onClick: () => {
                            setQuery("");
                            setSearch("");
                          },
                        }
                      : {
                          label: t("আবার খুঁজুন"),
                          onClick: () => void notices.refresh(),
                        }
                  }
                >
                  {query
                    ? t(
                        "অন্য শিরোনাম দিয়ে খুঁজুন বা এই এলাকার সব নোটিশ দেখুন।",
                      )
                    : unchecked
                      ? t(
                          "উৎস যাচাইয়ের রেকর্ড নেই। পরে আবার খুঁজুন বা বিদ্যুৎ অফিসে যোগাযোগ করুন।",
                        )
                      : t("নতুন ঘোষণা এলে এখানে মূল উৎস ও সময় দেখা যাবে।")}
                </EmptyState>
              )}
      </ResultRegion>
      <Pager
        page={page}
        total={notices.data?.total ?? 0}
        size={10}
        onChange={setPage}
        disabled={pending || !notices.data}
      />
    </>
  );
}
export function Admin() {
  const t = useTranslations();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "overview";
  const setTab = (tab: string) => setParams({ tab });
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((x) => x + 1);
  return (
    <>
      <div className="admin-console">
        <PageBanner className="admin-intro">
          <p className="eyebrow">{t("সীমিত প্রশাসনিক প্রবেশাধিকার")}</p>
          <PageHeading>{t("অ্যাডমিন ড্যাশবোর্ড")}</PageHeading>

          <p className="hint">
            {t(
              "প্রকাশের আগে মূল উৎস ও এলাকার সীমানা হাতে যাচাই করুন। প্রশাসনিক যাচাই নিজে সরকারি অনুমোদন নয়।",
            )}
          </p>
          {tab === "overview" && <AdminOverview />}
        </PageBanner>
        <div className="toolbar admin-tabs">
          {(
            [
              ["overview", t("সারাংশ")],
              ["areas", t("এলাকা")],
              ["reports", t("রিপোর্ট")],
              ["offices", t("বিদ্যুৎ অফিস")],
              ["mappings", t("বিদ্যুৎ বিতরণ লাইনের আওতা")],
              ["publishers", t("নোটিশ প্রকাশক")],
              ["audit", t("পরিবর্তনের ইতিহাস")],
              ["notices", t("নোটিশ")],
              ["schedules", t("সময়সূচি")],
              ["events", t("ঘটনা")],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              className={`${tab === key ? "btn-primary" : ""}`}
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {tab === "overview" && <AccountDirectory />}
      {tab === "reports" && <ModerationWorkspace />}
      {tab === "offices" && (
        <RegistryWorkspace key="offices" entity="offices" />
      )}
      {tab === "mappings" && (
        <RegistryWorkspace key="mappings" entity="mappings" />
      )}
      {tab === "publishers" && <OfficeDirectory />}
      {tab === "audit" && <AdminAudit />}
      {tab === "areas" && <AdminAreas version={version} reload={reload} />}
      {tab === "notices" && <AdminNotices version={version} reload={reload} />}
      {tab === "schedules" && (
        <AdminSchedules version={version} reload={reload} />
      )}
      {tab === "events" && <AdminEvents version={version} reload={reload} />}
    </>
  );
}
function AdminAreas({
  version,
  reload,
}: {
  version: number;
  reload: () => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const list = useList<Location>("/api/admin/list/locations", version);
  const action = useAsyncAction(reload);
  const [edit, setEdit] = useState<Location | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      body = {
        version: edit?.version || 1,
        name_bn: f.get("name_bn"),
        name_en: f.get("name_en") || null,
        slug: f.get("slug"),
        kind: f.get("kind"),
        parent_id: f.get("parent_id") || null,
        aliases: String(f.get("aliases") || "")
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      };
    if (
      await action.run(() =>
        api(edit ? `/api/admin/locations/${edit.id}` : "/api/admin/locations", {
          method: edit ? "PUT" : "POST",
          body: JSON.stringify(body),
        }),
      )
    )
      setEdit(null);
  }
  return (
    <div className="admin-grid">
      <Card title={edit ? t("এলাকা সম্পাদনা") : t("নতুন এলাকা")}>
        <p className="hint">
          {t(
            "বাস্তব প্রশাসনিক সম্পর্ক ও উৎস যাচাইয়ের আগে এলাকা যাচাইকৃত হিসেবে চিহ্নিত করবেন না।",
          )}
        </p>
        <form className="form-stack" onSubmit={submit} key={edit?.id || "new"}>
          <Field label={t("বাংলা নাম")}>
            <TextInput
              name="name_bn"
              className="input-bordered"
              defaultValue={edit?.name_bn}
              required
              minLength={2}
            />
          </Field>
          <Field label={t("ইংরেজি নাম (ঐচ্ছিক)")}>
            <TextInput
              name="name_en"
              className="input-bordered"
              defaultValue={edit?.name_en || ""}
              minLength={2}
            />
          </Field>
          <Field label={t("বিকল্প নাম (কমা দিয়ে আলাদা করুন)")}>
            <TextInput
              name="aliases"
              className="input-bordered"
              defaultValue={edit?.aliases?.join(", ") || ""}
            />
          </Field>
          <Field label={t("লিংকের সংক্ষিপ্ত নাম")}>
            <TextInput
              name="slug"
              className="input-bordered"
              defaultValue={edit?.slug}
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
            />
          </Field>
          <Field label={t("স্তর")}>
            <Select
              name="kind"
              className="select-bordered"
              defaultValue={edit?.kind || "division"}
            >
              {[
                "division",
                "district",
                "upazila",
                "city_corporation",
                "union",
                "ward",
                "village",
                "neighborhood",
              ].map((x) => (
                <option key={x} value={x}>
                  {uiLabel(x, t)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("মূল এলাকা")}>
            <Select
              name="parent_id"
              className="select-bordered"
              defaultValue={edit?.parent_id || ""}
            >
              <option value="">{t("কোনোটি নয়")}</option>
              {list.data?.items
                .filter((x) => x.id !== edit?.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {placeLabel(x.name_bn)} · {uiLabel(x.kind, t)}
                  </option>
                ))}
            </Select>
          </Field>
          <ErrorBox message={action.error} />
          <Submit busy={action.busy}>{t("সংরক্ষণ")}</Submit>
          {edit && (
            <Button type="button" onClick={() => setEdit(null)}>
              {t("বাতিল")}
            </Button>
          )}
        </form>
      </Card>
      <Card title={t("এলাকার তালিকা")}>
        <ListControls
          list={list}
          statuses={["verified", "unverified"]}
          kinds={[
            "division",
            "district",
            "city_corporation",
            "upazila",
            "ward",
            "union",
            "village",
            "neighborhood",
          ]}
          location
        />
        <ErrorBox message={list.error} />
        {list.data?.items.map((x) => (
          <RecordCard key={x.id}>
            <strong>
              {placeLabel(x.name_bn)} · {uiLabel(x.kind, t)}
            </strong>
            <span>
              {uiLabel(x.verification_status, t)} · {x.slug}
            </span>
            <AuditTrail entity="locations" id={x.id} />
            <div className="inline-actions">
              <Button
                className="btn-sm"
                disabled={action.busy}
                onClick={() => setEdit(x)}
              >
                {t("সম্পাদনা")}
              </Button>
              {x.verification_status === "verified" && (
                <Button
                  disabled={action.busy}
                  className="btn-sm"
                  onClick={() => {
                    const reason = window.prompt(
                      t(
                        "এলাকার যাচাই স্থগিতের কারণ (কমপক্ষে ৫ অক্ষর)। ইতিহাস থাকবে, সংশ্লিষ্ট ঘোষণা প্রতিস্থাপিত হিসেবে চিহ্নিত হবে।",
                      ),
                    );
                    if (
                      reason &&
                      reason.trim().length >= 5 &&
                      confirm(
                        t("এই এলাকা নতুন করে বাছাইয়ের জন্য অনুপলব্ধ করবেন?"),
                      )
                    )
                      action.run(() =>
                        api(`/api/admin/locations/${x.id}/deactivate`, {
                          method: "POST",
                          body: JSON.stringify({ version: x.version, reason }),
                        }),
                      );
                  }}
                >
                  {t("যাচাই স্থগিত")}
                </Button>
              )}
              {x.verification_status !== "verified" && (
                <Button
                  className="btn-sm"
                  onClick={() => {
                    const url = window.prompt(
                      t("যাচাই করা মূল উৎসের নিরাপদ লিংক দিন"),
                    );
                    if (url)
                      action.run(() =>
                        api(`/api/admin/locations/${x.id}/verify`, {
                          method: "POST",
                          body: JSON.stringify({
                            source_url: url,
                            version: x.version,
                          }),
                        }),
                      );
                  }}
                >
                  {t("উৎস দিয়ে যাচাই")}
                </Button>
              )}
              <Button
                className="btn-sm btn-error btn-outline"
                onClick={() => {
                  if (
                    window.confirm(
                      t(
                        "অব্যবহৃত এলাকা স্থায়ীভাবে মুছবেন? সংযুক্ত রেকর্ড থাকলে মুছতে দেওয়া হবে না।",
                      ),
                    )
                  )
                    action.run(() =>
                      api(`/api/admin/locations/${x.id}?version=${x.version}`, {
                        method: "DELETE",
                      }),
                    );
                }}
              >
                {t("মুছুন")}
              </Button>
            </div>
          </RecordCard>
        ))}
        {!list.loading && !list.error && !list.data?.items.length && (
          <EmptyState title={t("এলাকা নেই")}>
            {t("প্রথমে বিভাগ, তারপর জেলা ও ছোট এলাকা তৈরি করুন।")}
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
function AdminSchedules({
  version,
  reload,
}: {
  version: number;
  reload: () => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const list = useList<Schedule>("/api/admin/list/schedules", version);
  const [noticeId, setNoticeId] = useState("");
  const action = useAsyncAction(reload),
    [edit, setEdit] = useState<Schedule | null>(null);
  const [coverage, setCoverage] = useState<{ id: string; name_bn: string }[]>(
    [],
  );
  const [picked, setPicked] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      version: edit?.version || 1,
      category: f.get("category"),
      location_ids: coverage.map((x) => x.id),
      coverage_scope: f.get("coverage_scope"),
      notice_id: f.get("notice_id"),
      location_id: f.get("location_id"),
      starts_at: bdToIso(String(f.get("starts_at"))),
      ends_at: bdToIso(String(f.get("ends_at"))),
    };
    if (
      await action.run(() =>
        api(edit ? `/api/admin/schedules/${edit.id}` : "/api/admin/schedules", {
          method: edit ? "PUT" : "POST",
          body: JSON.stringify(body),
        }),
      )
    )
      setEdit(null);
  }
  return (
    <div className="admin-grid">
      <Card title={edit ? t("সময়সূচি সম্পাদনা") : t("ঘোষিত সময়সূচি")}>
        <form className="form-stack" onSubmit={submit} key={edit?.id || "new"}>
          <NoticeSelector value={noticeId} onChange={setNoticeId} />
          <LocationPicker
            value={picked}
            onChange={(id) => {
              setPicked(id);
              if (id)
                api<Location>(`/api/locations/${id}`)
                  .then((loc) =>
                    setCoverage((old) =>
                      old.some((x) => x.id === id) ? old : [...old, loc],
                    ),
                  )
                  .catch((e) => toast.error(e.message));
            }}
          />
          <input
            type="hidden"
            name="location_id"
            value={coverage[0]?.id || edit?.location_id || ""}
          />
          {coverage.map((x) => (
            <Button
              key={x.id}
              type="button"
              className="btn-sm"
              onClick={() => setCoverage(coverage.filter((y) => y.id !== x.id))}
            >
              {placeLabel(x.name_bn)} ×
            </Button>
          ))}
          <Field label={t("কারণ / বিভাগ")}>
            <TextInput
              name="category"

              defaultValue={edit?.category || "maintenance"}
              required
            />
          </Field>
          <Field label={t("ঘোষিত আওতা")}>
            <Select
              name="coverage_scope"

              defaultValue={edit?.coverage_scope || "named_locations"}
            >
              <option value="named_locations">
                {t("শুধু নামযুক্ত এলাকাসমূহ")}
              </option>
              <option value="entire_administrative_area">
                {t("সমগ্র নির্বাচিত প্রশাসনিক এলাকা (মূল উৎস অনুসারে)")}
              </option>
            </Select>
          </Field>
          <BanglaDatePicker
            label={t("শুরু · বাংলাদেশ")}
            name="starts_at"
            required
            defaultValue={edit ? localInputTime(new Date(edit.starts_at)) : ""}
          />
          <BanglaDatePicker
            label={t("শেষ · বাংলাদেশ")}
            name="ends_at"
            required
            defaultValue={edit ? localInputTime(new Date(edit.ends_at)) : ""}
          />
          <ErrorBox message={action.error} />
          <Submit busy={action.busy}>{t("সংরক্ষণ")}</Submit>
          {edit && (
            <Button type="button" onClick={() => setEdit(null)}>
              {t("বাতিল")}
            </Button>
          )}
        </form>
      </Card>
      <Card title={t("সময়সূচির তালিকা")}>
        <ListControls
          list={list}
          statuses={[
            "draft",
            "published",
            "cancelled",
            "superseded",
            "archived",
          ]}
          location
          office
          category
        />
        {list.data?.items.map((x) => (
          <RecordCard key={x.id} data-schedule-id={x.id}>
            <strong>
              {shortTime(x.starts_at)} → {shortTime(x.ends_at)}
            </strong>
            <span>
              {uiLabel(x.status, t)} · {uiLabel(x.lifecycle, t)} ·{" "}
              {x.location_name || x.location_id}
            </span>
            <PublicationActions kind="schedules" item={x} reload={reload} />
            <AuditTrail entity="schedules" id={x.id} />
            <div className="inline-actions">
              <Button
                className="btn-sm"
                onClick={() => {
                  setEdit(x);
                  setNoticeId(x.notice_id);
                  setCoverage(x.coverage || []);
                  setPicked("");
                }}
              >
                {t("সম্পাদনা")}
              </Button>
              <Button
                className="btn-sm btn-outline btn-error"
                onClick={() => {
                  if (
                    window.confirm(
                      t(
                        "শুধু অপ্রকাশিত খসড়া মুছবেন? প্রকাশিত সময়সূচি বাতিল বা আর্কাইভ করুন।",
                      ),
                    )
                  )
                    action.run(() =>
                      api(`/api/admin/schedules/${x.id}?version=${x.version}`, {
                        method: "DELETE",
                      }),
                    );
                }}
              >
                {t("মুছুন")}
              </Button>
            </div>
          </RecordCard>
        ))}
        <ErrorBox message={list.error} />
        {!list.loading && !list.error && !list.data?.items.length && (
          <EmptyState title={t("সময়সূচি নেই")}>
            {t("যাচাইকৃত নোটিশ ও এলাকা দরকার।")}
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
function AdminEvents({
  version,
  reload,
}: {
  version: number;
  reload: () => void;
}) {
  const t = useTranslations();
  const areas = useData<Page<Location>>(
      `/api/locations?page_size=100&v=${version}`,
    ),
    [area, setArea] = useState("");
  const list = useList<Event>("/api/admin/list/events", version);
  const action = useAsyncAction(reload);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await action.run(() =>
      api("/api/admin/events", {
        method: "POST",
        body: JSON.stringify({
          location_id: f.get("location_id"),
          started_at: bdToIso(String(f.get("started_at"))),
          start_evidence: f.get("start_evidence"),
        }),
      }),
    );
  }
  return (
    <div className="admin-grid">
      <Card title={t("প্রমাণসহ বিভ্রাট রেকর্ড")}>
        <p className="hint">
          {t(
            "ব্যক্তিগত রিপোর্ট বা সময়সূচি থেকে স্বয়ংক্রিয় ঘটনা তৈরি হয় না।",
          )}
        </p>
        <form className="form-stack" onSubmit={submit}>
          <AreaChooser
            items={areas.data?.items || []}
            value={area}
            onChange={setArea}
          />
          <input type="hidden" name="location_id" value={area} />
          <BanglaDatePicker
            label={t("শুরু · বাংলাদেশ")}
            name="started_at"
            required
          />
          <Field label={t("শুরুর প্রমাণ")}>
            <TextArea
              name="start_evidence"
              className="textarea-bordered"
              minLength={12}
              required
            />
          </Field>
          <ErrorBox message={action.error} />
          <Submit busy={action.busy}>{t("ঘটনা রেকর্ড")}</Submit>
        </form>
      </Card>
      <Card title={t("যাচাইকৃত ঘটনার তালিকা")}>
        <ListControls list={list} statuses={["open", "completed"]} location />
        {Array.isArray(list.data?.items) &&
          list.data.items.map((x) => (
            <RecordCard key={x.id}>
              <strong>
                {shortTime(x.started_at)} →{" "}
                {x.restored_at ? shortTime(x.restored_at) : t("ফেরার তথ্য নেই")}
              </strong>
              <span>
                {t("শুরুর প্রমাণ: ")}
                {x.start_evidence}
              </span>
              <AuditTrail entity="outage_events" id={x.id} />
              {x.restoration_evidence && (
                <span>
                  {t("ফেরার প্রমাণ: ")}
                  {x.restoration_evidence}
                </span>
              )}
              {!x.restored_at && (
                <Button
                  className="btn-sm"
                  onClick={() => {
                    const evidence = window.prompt(
                      t("পুনরুদ্ধারের প্রমাণ লিখুন (কমপক্ষে ১২ অক্ষর)"),
                    );
                    if (!evidence) return;
                    const time = window.prompt(
                      t(
                        "ফেরার সময়, বাংলাদেশ সময় (বছর-মাস-দিন ও ঘণ্টা:মিনিট)",
                      ),
                      localInputTime(new Date()),
                    );
                    if (time)
                      action.run(() =>
                        api(`/api/admin/events/${x.id}/restore`, {
                          method: "POST",
                          body: JSON.stringify({
                            evidence,
                            version: x.version,
                            restored_at: bdToIso(time),
                          }),
                        }),
                      );
                  }}
                >
                  {t("প্রমাণ দিয়ে ফিরেছে চিহ্নিত")}
                </Button>
              )}
            </RecordCard>
          ))}
      </Card>
    </div>
  );
}
