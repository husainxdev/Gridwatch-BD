import { usePlaceLabel, useTranslations } from "./language";
import { uiLabel, formatNumber } from "./bangla";
import { useEffect, useState, type FormEvent } from "react";
import { api, shortTime, type Page } from "./client";
import {
  Card,
  TextInput,
  TextArea,
  Button,
  Select,
  RecordCard,
  ExternalLinkIcon,
} from "./components/ui";
import { LocationPicker } from "./components/LocationPicker";
import { AuditTrail, ListControls, useList, useRequest } from "./management";
import toast from "react-hot-toast";

type Record = {
  id: string;
  version: number;
  name_bn: string;
  name_en: string;
  source_url: string;
  verification_status: string;
  is_active: boolean;
  verified_at: string | null;
  feeder_name: string;
  coverage_description: string;
  office_id: string;
  location_id: string;
  office_name?: string;
  location_name?: string;
  usable?: boolean;
};
export function RegistryWorkspace({
  entity,
}: {
  entity: "offices" | "mappings";
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const [revision, setRevision] = useState(0);
  const list = useList<Record>(`/api/admin/registry/${entity}`, revision);
  const [edit, setEdit] = useState<Record | null>(null),
    [area, setArea] = useState(""),
    [office, setOffice] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const reload = () => setRevision((v) => v + 1);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const data =
      entity === "offices"
        ? { name_bn: f.get("name_bn"), name_en: f.get("name_en") }
        : {
            feeder_name: f.get("feeder_name"),
            coverage_description: f.get("coverage_description"),
            office_id: office,
            location_id: area,
          };
    if (entity === "mappings" && (!office || !area)) {
      setError(t("যাচাইকৃত অফিস ও এলাকা বাছুন।"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/api/admin/registry/${entity}${edit ? `/${edit.id}` : ""}`, {
        method: edit ? "PUT" : "POST",
        body: JSON.stringify({
          ...data,
          source_url: f.get("source_url"),
          version: edit?.version || 1,
        }),
      });
      toast.success(t("যাচাই-বাকি রেকর্ড সংরক্ষিত"));
      setEdit(null);
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function action(r: Record, action: string) {
    if (busy) return;
    const reason =
      action === "delete"
        ? ""
        : prompt(
            t(
              "যাচাই / পরিবর্তনের কারণ ও কী প্রমাণ দেখেছেন লিখুন (কমপক্ষে ৫ অক্ষর)",
            ),
          );
    if (reason === null || (action !== "delete" && reason.trim().length < 5))
      return;
    if (
      !confirm(
        action === "delete"
          ? t("শুধু কখনো যাচাই না-করা অব্যবহৃত খসড়া মুছবে। নিশ্চিত?")
          : action === "verify"
            ? t(
                "মূল উৎসে এই অফিস বা বিদ্যুৎ বিতরণ লাইনের আওতা সরাসরি নিশ্চিত করেছেন? এটি আপনার উৎস পর্যালোচনা, সরকারি অনুমোদন নয়।",
              )
            : t(
                "রেকর্ডের সক্রিয়তা বদলাবে; পুনরায় উৎস পর্যালোচনা লাগবে। ইতিহাস থাকবে। নিশ্চিত?",
              ),
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/api/admin/registry/${entity}/${r.id}${action === "delete" ? `?version=${r.version}` : `/${action}`}`,
        {
          method: action === "delete" ? "DELETE" : "POST",
          ...(action === "delete"
            ? {}
            : { body: JSON.stringify({ version: r.version, reason }) }),
        },
      );
      toast.success(t("পরিবর্তন সংরক্ষিত"));
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        {t(
          "কেবল মূল উৎসে উল্লেখিত পরিচয় ও আওতা লিখুন। প্রশাসনিক এলাকা থেকে বিতরণ লাইন অনুমান করবেন না। ডেমো বা বানানো অফিস বা কোড যোগ করবেন না। এই নিবন্ধন তালিকা ঘোষিত সময়সূচির আওতা বদলায় না।",
        )}
      </p>
      <div className="admin-grid">
        <Card
          title={
            edit
              ? t("নিবন্ধনের তথ্য সম্পাদনা")
              : entity === "offices"
                ? t("বিদ্যুৎ অফিস যোগ")
                : t("উৎসসহ বিদ্যুৎ বিতরণ লাইনের আওতা যোগ")
          }
        >
          <form
            className="form-stack"
            onSubmit={submit}
            key={edit?.id || "new"}
          >
            <fieldset disabled={busy} className="form-stack">
              {entity === "offices" ? (
                <>
                  <label>
                    {t("বাংলা নাম")}
                    <TextInput
                      name="name_bn"
                      defaultValue={edit?.name_bn}
                      minLength={2}
                      maxLength={160}
                      required
                    />
                  </label>
                  <label>
                    {t("ইংরেজি নাম")}
                    <TextInput
                      name="name_en"
                      defaultValue={edit?.name_en}
                      minLength={2}
                      maxLength={160}
                      required
                    />
                  </label>
                </>
              ) : (
                <>
                  <OfficeSelector value={office} onChange={setOffice} />
                  <label>
                    {t("উৎসে লেখা বিতরণ লাইনের নাম")}
                    <TextInput
                      name="feeder_name"
                      defaultValue={edit?.feeder_name}
                      minLength={2}
                      maxLength={160}
                      required
                    />
                  </label>
                  <LocationPicker value={area} onChange={setArea} />
                  <label>
                    {t("উৎসে লেখা নির্দিষ্ট আওতা ও সীমাবদ্ধতা")}
                    <TextArea
                      name="coverage_description"
                      defaultValue={edit?.coverage_description}
                      minLength={12}
                      maxLength={1000}
                      required
                    />
                  </label>
                </>
              )}
              <label>
                {t("মূল প্রমাণের নিরাপদ লিংক")}
                <TextInput
                  name="source_url"
                  type="url"
                  pattern="https://.*"
                  defaultValue={edit?.source_url}
                  required
                />
              </label>
              <p className="hint">
                {t(
                  "সংরক্ষণ করলেই যাচাই সম্পন্ন হয় না। সম্পাদনার পর আবার যাচাই দরকার। অফিস বদলালে তার আওতার তথ্যও যাচাই-বাকি হবে।",
                )}
              </p>
              <Button className="btn-primary" disabled={busy}>
                {busy ? t("অপেক্ষা করুন…") : t("খসড়া সংরক্ষণ")}
              </Button>
              {edit && (
                <Button
                  type="button"

                  onClick={() => setEdit(null)}
                >
                  {t("সম্পাদনা বাতিল")}
                </Button>
              )}
            </fieldset>
            {error && <p role="alert">{t(error)}</p>}
          </form>
        </Card>
        <Card
          title={
            entity === "offices"
              ? t("উৎসযুক্ত বিদ্যুৎ অফিস")
              : t("পর্যালোচিত বিদ্যুৎ বিতরণ লাইনের আওতা")
          }
        >
          <ListControls
            list={list}
            statuses={["verified", "unverified"]}
            dates={false}
          />
          <div className="toolbar">
            <label>
              {t("সক্রিয়তা")}
              <Select
                value={list.params.get("active") || ""}
                onChange={(e) => list.update("active", e.target.value)}
              >
                <option value="">{t("সব")}</option>
                <option value="true">{t("সক্রিয়")}</option>
                <option value="false">{t("স্থগিত")}</option>
              </Select>
            </label>
            {entity === "mappings" && (
              <>
                <label>
                  {t("অফিসের পরিচয় নম্বর")}
                  <TextInput
                    value={list.params.get("office_id") || ""}
                    onChange={(e) => list.update("office_id", e.target.value)}
                  />
                </label>
                <label>
                  {t("এলাকার পরিচয় নম্বর")}
                  <TextInput
                    value={list.params.get("location_id") || ""}
                    onChange={(e) => list.update("location_id", e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          {list.data?.items.map((r) => (
            <RecordCard key={r.id}>
              <strong>
                {entity === "offices"
                  ? `${r.name_bn} · ${r.name_en}`
                  : r.feeder_name}
              </strong>
              <span>
                {uiLabel(r.verification_status, t)} ·{" "}
                {r.is_active ? t("সক্রিয়") : t("স্থগিত")}
                {t(" · সংস্করণ")} {formatNumber(r.version)}
              </span>
              {entity === "mappings" && (
                <>
                  <span>
                    {r.office_name} → {placeLabel(r.location_name)}
                  </span>
                  <p>{r.coverage_description}</p>
                  <span>
                    {r.usable
                      ? t("অফিস, এলাকা ও আওতার বর্তমান উৎস পর্যালোচনা মেলে")
                      : t(
                          "ব্যবহারের আগে অফিস, এলাকা ও আওতা পুনরায় যাচাই দরকার",
                        )}
                  </span>
                </>
              )}
              <a href={r.source_url} target="_blank" rel="noreferrer">
                {t("মূল উৎস ")}
                <ExternalLinkIcon />
              </a>
              <span>
                {t("শেষ উৎস পর্যালোচনা:")}{" "}
                {r.verified_at ? shortTime(r.verified_at) : t("এখনো হয়নি")}
              </span>
              <div className="inline-actions">
                <Button
                  className="btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setEdit(r);
                    setOffice(r.office_id || "");
                    setArea(r.location_id || "");
                  }}
                >
                  {t("সম্পাদনা")}
                </Button>
                {r.is_active && r.verification_status !== "verified" && (
                  <Button
                    className="btn-sm"
                    disabled={busy}
                    onClick={() => action(r, "verify")}
                  >
                    {t("উৎস দেখে যাচাই")}
                  </Button>
                )}
                <Button
                  className="btn-sm"
                  disabled={busy}
                  onClick={() =>
                    action(r, r.is_active ? "deactivate" : "activate")
                  }
                >
                  {r.is_active ? t("স্থগিত") : t("সক্রিয় করুন")}
                </Button>
                <Button
                  className="btn-sm"
                  disabled={busy}
                  onClick={() => action(r, "delete")}
                >
                  {t("খসড়া মুছুন")}
                </Button>
              </div>
              <AuditTrail
                entity={
                  entity === "offices"
                    ? "electricity_offices"
                    : "feeder_mappings"
                }
                id={r.id}
              />
            </RecordCard>
          ))}
        </Card>
      </div>
    </>
  );
}
function OfficeSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const placeLabel = usePlaceLabel();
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
  const result = useRequest<Page<Record>>(
    `/api/admin/registry/offices?status=verified&active=true&search=${encodeURIComponent(query)}&page=${page}&page_size=10`,
  );
  return (
    <div>
      <label>
        {t("যাচাইকৃত অফিস খুঁজুন")}
        <TextInput
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <label>
        {t("অফিস")}
        <Select
          aria-label={t("অফিস")}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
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
              {placeLabel(x.name_bn)}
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
          {t("আগের অফিস")}
        </Button>
        <Button
          type="button"
          className="btn-sm"
          disabled={!result.data || page * 10 >= result.data.total}
          onClick={() => setPage((p) => p + 1)}
        >
          {t("পরের অফিস")}
        </Button>
      </div>
    </div>
  );
}
