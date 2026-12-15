"use client";

import { useRef, useState } from "react";
import { api, type Location, type Page } from "../client";
import { LuCheck, LuMapPin, LuPlus } from "../icons";
import { usePlaceLabel, useTranslations } from "../language";
import { usePolling } from "../polling";
import { useSelectedArea } from "../selected-area";
import { SavedPager } from "./SavedPager";
import { Button } from "./ui";

type Saved = Location & {
  label: string;
  is_default: boolean;
  available: boolean;
};

export function SavedAreaSwitcher({
  account,
  expanded = false,
}: {
  account: string;
  expanded?: boolean;
}) {
  const t = useTranslations();
  const placeLabel = usePlaceLabel();
  const { area, choose, loading, open } = useSelectedArea();
  const [page, setPage] = useState(1);
  const saved = usePolling<Page<Saved>>(
    `/api/saved-areas?page=${page}`,
    account,
  );
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const items = saved.error ? [] : (saved.data?.items ?? []);

  async function run(action: () => Promise<void>) {
    if (locked.current || loading) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("এলাকা হালনাগাদ করা যায়নি।"),
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      className="saved-area-switcher"
      aria-label={t("দ্রুত সংরক্ষিত এলাকা বদল")}
    >
      <div className="saved-area-switcher-heading">
        <div>
          <strong>{t("আমার সংরক্ষিত এলাকা")}</strong>
          {expanded && <h2>{t("দ্রুত বাছাই")}</h2>}
        </div>
        <Button
          type="button"
          className="btn-outline btn-sm"
          aria-haspopup="dialog"
          disabled={busy || loading}
          onClick={(event) => open(event.currentTarget)}
        >
          {t("এলাকা পরিচালনা")}
        </Button>
      </div>
      {saved.error ? (
        <p className="hint" role="status">
          {t("সংরক্ষিত তালিকা লোড হয়নি।")}{" "}
          <Button type="button" onClick={() => void saved.refresh()}>
            {t("আবার চেষ্টা করুন")}
          </Button>
        </p>
      ) : saved.loading && !saved.data ? (
        <p className="hint" role="status">
          {t("সংরক্ষিত এলাকা লোড হচ্ছে…")}
        </p>
      ) : (
        <>
          {items.length ? (
            <div className="saved-area-switcher-items">
              {items.map((item) => {
                const selected = item.id === area?.id;
                const name = placeLabel(item.name_bn, item.name_en);
                return (
                  <Button
                    key={item.id}
                    type="button"
                    className={selected ? "btn-primary" : "btn-outline"}
                    aria-pressed={selected}
                    disabled={busy || loading || !item.available}
                    onClick={() => {
                      if (!selected) void run(() => choose(item.id));
                    }}
                  >
                    {selected ? (
                      <LuCheck aria-hidden="true" />
                    ) : (
                      <LuMapPin aria-hidden="true" />
                    )}
                    <span>
                      <strong>{item.label || name}</strong>
                      {item.label && <small>{name}</small>}
                      {item.is_default && <small>{t("ডিফল্ট")}</small>}
                      {!item.available && <small>{t("এখন অনুপলব্ধ")}</small>}
                    </span>
                  </Button>
                );
              })}
            </div>
          ) : (
            <p className="hint">{t("এখনো কোনো এলাকা সংরক্ষণ করা হয়নি।")}</p>
          )}
          <SavedPager
            page={page}
            total={saved.data?.total ?? -1}
            loading={saved.loading || busy}
            onChange={setPage}
          />
          {area &&
            area.verification_status === "verified" &&
            !items.some((item) => item.id === area.id) && (
              <Button
                type="button"
                className="btn-outline saved-area-add"
                disabled={busy || loading || saved.loading}
                onClick={() =>
                  void run(async () => {
                    await api(`/api/saved-areas/${area.id}`, {
                      method: "POST",
                    });
                    if (page !== 1) setPage(1);
                    else await saved.refresh();
                    setMessage(t("এলাকা সংরক্ষিত।"));
                  })
                }
              >
                <LuPlus aria-hidden="true" />
                {t("বর্তমান এলাকা সংরক্ষণ করুন")}
              </Button>
            )}
        </>
      )}
      {busy && <p role="status">{t("হালনাগাদ হচ্ছে…")}</p>}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
