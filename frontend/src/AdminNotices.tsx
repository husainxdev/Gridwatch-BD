"use client";

import { usePlaceLabel, useTranslations } from "./language";
import { BanglaDatePicker } from "./components/BanglaDatePicker";

import { useId, useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { createPortal } from "react-dom";
import { formatNumber, uiLabel } from "./bangla";
import {
  api,
  bdToIso,
  localInputTime,
  shortTime,
  type Location,
  type Notice,
} from "./client";
import { AreaDrawer } from "./components/AreaDrawer";
import { NoticeProvenance } from "./components/NoticeEvidence";
import {
  Button,
  Card,
  Field,
  RecordCard,
  Select,
  TextArea,
  TextInput,
} from "./components/ui";
import { LuCopy, LuMapPin } from "./icons";
import { AuditTrail, ListControls, useList } from "./management";
import { useSelectedArea } from "./selected-area";
import { useSession } from "./session";

type AdminNotice = Notice & {
  schedule_count: number;
  managed_schedule: {
    id: string;
    version: number;
    location_id: string;
    location_name: string;
    starts_at: string;
    ends_at: string;
  } | null;
};

const managePath = "/api/admin/managed-notices";

function WardPicker({
  area,
  locationId,
  label,
  fallbackName,
  onChange,
  disabled,
}: {
  area?: Location | null;
  locationId?: string;
  label: string;
  fallbackName?: string;
  onChange: (area: Location) => void;
  disabled?: boolean;
}) {
  const placeLabel = usePlaceLabel();
  const [drawer, setDrawer] = useState<{ area: Location | null } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { user } = useSession();
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        disabled={disabled}
        className="btn-outline"
        onClick={async () => {
          let initial = area ?? null;
          if (!area && locationId)
            initial = await api<Location>(`/api/locations/${locationId}`).catch(
              () => null,
            );
          setDrawer({ area: initial });
        }}
      >
        <LuMapPin aria-hidden="true" /> {label}
        {(area || fallbackName) &&
          ` · ${placeLabel(area?.name_bn ?? fallbackName, area?.name_en)}`}
      </Button>
      {drawer &&
        createPortal(
          <div onSubmit={(event) => event.stopPropagation()}>
            <AreaDrawer
              area={drawer.area}
              account={user?.id}
              onConfirm={async (id) => {
                const chosen = await api<Location>(`/api/locations/${id}`);
                onChange(chosen);
              }}
              onClose={() => {
                setDrawer(null);
                trigger.current?.focus();
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
}

function NoticeForm({
  edit,
  saved,
  cancel,
}: {
  edit: AdminNotice | null;
  saved: () => void;
  cancel: () => void;
}) {
  const t = useTranslations();
  const selected = useSelectedArea();
  const label = useId();
  const [area, setArea] = useState<Location | null>(null);
  const [source, setSource] = useState(edit?.source_url ?? "");
  const [verified, setVerified] = useState(edit?.verified ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const schedule = edit?.managed_schedule;
  const defaultArea = edit ? null : selected.area;
  const locationId = area?.id ?? schedule?.location_id ?? defaultArea?.id;
  const sourceEligible = /^https:\/\/[^\s/]+/i.test(source.trim());

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const date = (key: string) =>
      fields.get(key) ? bdToIso(String(fields.get(key))) : null;
    setError("");
    const starts = date("starts_at");
    const ends = date("ends_at");
    if (
      !locationId ||
      !starts ||
      !ends ||
      Date.parse(ends) <= Date.parse(starts)
    ) {
      setError(t("এলাকা বেছে নিন এবং শেষের সময় শুরুর পরে রাখুন।"));
      return;
    }
    setSaving(true);
    try {
      await api(edit ? `${managePath}/${edit.id}` : managePath, {
        method: edit ? "PUT" : "POST",
        body: JSON.stringify({
          version: edit?.version ?? 1,
          schedule_version: schedule?.version ?? null,
          location_id: locationId,
          title: fields.get("title"),
          body: fields.get("body"),
          starts_at: starts,
          ends_at: ends,
          source_url: source.trim() || null,
          publisher: fields.get("publisher"),
          published_at: date("published_at"),
          fetched_at:
            edit?.source_url === source.trim()
              ? (edit.fetched_at ?? null)
              : null,
          valid_from: edit?.valid_from ?? null,
          valid_to: edit?.valid_to ?? null,
          verified,
          publication: fields.get("publication"),
        }),
      });
      toast.success(t("নোটিশ ও সময়সূচি সংরক্ষিত হয়েছে।"));
      saved();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title={edit ? t("নোটিশ সম্পাদনা") : t("মূল নোটিশ যোগ")}>
      <form className="form-stack" id="admin-notice-form" onSubmit={submit}>
        <div className="field" role="group" aria-labelledby={label}>
          <span id={label}>{t("এলাকা / ওয়ার্ড")}</span>
          <WardPicker
            area={area ?? defaultArea}
            locationId={locationId}
            fallbackName={schedule?.location_name}
            label={t("নোটিশের এলাকা বেছে নিন")}
            onChange={setArea}
            disabled={saving}
          />
        </div>
        <Field label={t("শিরোনাম")}>
          <TextInput
            name="title"
            defaultValue={edit?.title}
            required
            minLength={4}
            maxLength={240}
          />
        </Field>
        <Field label={t("বিবরণ (ঐচ্ছিক)")}>
          <TextArea
            name="body"
            defaultValue={edit?.body ?? ""}
            maxLength={10000}
          />
        </Field>
        {(
          [
            ["starts_at", t("শুরুর সময় · বাংলাদেশ"), schedule?.starts_at],
            ["ends_at", t("শেষের সময় · বাংলাদেশ"), schedule?.ends_at],
            [
              "published_at",
              t("উৎসে প্রকাশের সময় · বাংলাদেশ"),
              edit?.published_at,
            ],
          ] as const
        ).map(([name, text, value]) => (
          <BanglaDatePicker
            key={name}
            label={text}
            name={name}
            required={name !== "published_at"}
            defaultValue={value ? localInputTime(new Date(value)) : undefined}
          />
        ))}
        <Field label={t("উৎসের নাম")}>
          <TextInput
            name="publisher"
            required
            minLength={2}
            maxLength={160}
            defaultValue={edit?.publisher}
          />
        </Field>
        <Field label={t("উৎসের লিংক")}>
          <TextInput
            name="source_url"
            type="url"
            placeholder="https://…"
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setVerified(false);
            }}
          />
        </Field>
        <label className="admin-notice-verify">
          <input
            type="checkbox"
            checked={verified}
            disabled={!sourceEligible || saving}
            onChange={(event) => setVerified(event.target.checked)}
          />
          {t("মূল উৎস যাচাই করা হয়েছে")}
        </label>
        {!sourceEligible && (
          <p className="hint">{t("যাচাই করতে মূল উৎসের নিরাপদ লিংক দিন।")}</p>
        )}
        <Field label={t("প্রকাশ")}>
          <Select
            name="publication"
            key={verified ? "verified" : "draft"}
            defaultValue={
              edit?.lifecycle === "published" && verified
                ? "published"
                : "draft"
            }
          >
            <option value="draft">{t("খসড়া")}</option>
            <option value="published" disabled={!verified}>
              {t("প্রকাশিত")}
            </option>
          </Select>
        </Field>
        {error && (
          <p role="alert" className="alert alert-error">
            {t(error)}
          </p>
        )}
        <Button className="btn-primary" disabled={saving} type="submit">
          {saving ? t("সংরক্ষণ হচ্ছে…") : t("সংরক্ষণ")}
        </Button>
        {edit && (
          <Button type="button" onClick={cancel} disabled={saving}>
            {t("বাতিল")}
          </Button>
        )}
      </form>
    </Card>
  );
}

export function AdminNotices({
  version,
  reload,
}: {
  version: number;
  reload: () => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const list = useList<AdminNotice>("/api/admin/list/notices", version);
  const [edit, setEdit] = useState<AdminNotice | null>(null);
  const [formRevision, setFormRevision] = useState(0);
  const [filterArea, setFilterArea] = useState<Location | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(
    item: AdminNotice,
    action: "publish" | "withdraw" | "duplicate",
  ) {
    setBusy(true);
    setError("");
    try {
      const managedPublish = action === "publish" && item.managed_schedule;
      const path =
        action === "duplicate" || managedPublish
          ? `${managePath}/${item.id}/${action}`
          : `/api/admin/notices/${item.id}/${action}`;
      const updated = await api<AdminNotice>(path, {
        method: "POST",
        body: JSON.stringify({
          version: item.version,
          ...(managedPublish
            ? { schedule_version: managedPublish.version }
            : {}),
          ...(action === "withdraw"
            ? { reason: t("অ্যাডমিন প্রকাশ বন্ধ করেছেন") }
            : {}),
        }),
      });
      if (
        action === "duplicate" &&
        (updated.schedule_count === 0 || updated.managed_schedule)
      )
        setEdit(updated);
      else if (edit?.id === item.id) setEdit(null);
      toast.success(
        action === "duplicate"
          ? t("খসড়া অনুলিপি তৈরি হয়েছে।")
          : t("প্রকাশের অবস্থা বদলেছে।"),
      );
      reload();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-grid">
      <NoticeForm
        key={edit?.id ?? formRevision}
        edit={edit}
        cancel={() => setEdit(null)}
        saved={() => {
          setEdit(null);
          setFormRevision((id) => id + 1);
          reload();
        }}
      />
      <Card title={t("নোটিশ তালিকা")}>
        <div className="inline-actions">
          <WardPicker
            area={
              filterArea?.id === list.params.get("location_id")
                ? filterArea
                : null
            }
            locationId={list.params.get("location_id") ?? undefined}
            label={t("ওয়ার্ড দিয়ে ফিল্টার")}
            onChange={(value) => {
              setFilterArea(value);
              list.update("location_id", value.id);
            }}
          />
          {list.params.has("location_id") && (
            <Button
              type="button"
              onClick={() => list.update("location_id", "")}
            >
              {t("সব এলাকা")}
            </Button>
          )}
        </div>
        <ListControls
          list={list}
          statuses={["draft", "published", "withdrawn", "archived"]}
          dates={false}
          sorting={false}
        />
        {(error || list.error) && (
          <p role="alert" className="alert alert-error">
            {error || list.error}
          </p>
        )}
        {!list.loading && !list.error && !list.data?.items.length && (
          <p>{t("এই ফিল্টারে কোনো নোটিশ নেই।")}</p>
        )}
        {list.data?.items.map((item) => (
          <RecordCard key={item.id}>
            <strong>{item.title}</strong>
            <p>
              {uiLabel(item.lifecycle, t)}
              {t(" · সংস্করণ ")}
              {formatNumber(item.version)}
            </p>
            {item.managed_schedule && (
              <p>
                {placeLabel(item.managed_schedule.location_name)} ·{" "}
                {shortTime(item.managed_schedule.starts_at)} —{" "}
                {shortTime(item.managed_schedule.ends_at)}
              </p>
            )}
            <NoticeProvenance notice={item} />
            <AuditTrail entity="notices" id={item.id} />
            {item.managed_schedule && (
              <AuditTrail entity="schedules" id={item.managed_schedule.id} />
            )}
            <div className="inline-actions">
              {item.schedule_count === 0 || item.managed_schedule ? (
                <Button
                  type="button"
                  onClick={() => {
                    setEdit(item);
                    document
                      .getElementById("admin-notice-form")
                      ?.scrollIntoView();
                  }}
                >
                  {t("সম্পাদনা")}
                </Button>
              ) : (
                <p className="hint">
                  {t("একাধিক এলাকার সময় পাল্টাতে সময়সূচি বিভাগ খুলুন।")}
                </p>
              )}
              <Button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() => void change(item, "duplicate")}
              >
                <LuCopy aria-hidden="true" />
                {t(" অনুলিপি করুন")}
              </Button>
              {item.lifecycle === "published" ? (
                <Button
                  type="button"
                  className="btn-outline"
                  disabled={busy}
                  onClick={() => void change(item, "withdraw")}
                >
                  {t("প্রকাশ বন্ধ করুন")}
                </Button>
              ) : (
                item.verified && (
                  <Button
                    type="button"
                    className="btn-primary"
                    disabled={busy}
                    onClick={() => void change(item, "publish")}
                  >
                    {t("প্রকাশ")}
                  </Button>
                )
              )}
            </div>
          </RecordCard>
        ))}
      </Card>
    </div>
  );
}
