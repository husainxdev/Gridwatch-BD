"use client";

import { usePlaceLabel, useTranslations } from "../language";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { api, type Location, type Page } from "../client";
import { LuX } from "../icons";
import { usePolling } from "../polling";
import { DrawerAreaPicker } from "./DrawerAreaPicker";
import { ResultRegion, SkeletonMessage } from "./Skeleton";
import { SavedPager } from "./SavedPager";
import { Button, Field, TextInput } from "./ui";

type Saved = Location & {
  label: string;
  is_default: boolean;
  available: boolean;
};

const recentKey = (account?: string) =>
  `gridwatch-recent-areas:${account ?? "guest"}`;

function recentIds(account?: string): string[] {
  try {
    const data: unknown = JSON.parse(
      localStorage.getItem(recentKey(account)) ?? "[]",
    );
    return Array.isArray(data)
      ? data
          .filter(
            (value): value is string =>
              typeof value === "string" &&
              /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value),
          )
          .slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function rememberArea(id: string, account?: string) {
  try {
    localStorage.setItem(
      recentKey(account),
      JSON.stringify(
        [id, ...recentIds(account).filter((previous) => previous !== id)].slice(
          0,
          5,
        ),
      ),
    );
  } catch {
    // Selecting an area still succeeds without device history.
  }
}

export function AreaDrawer({
  area,
  account,
  initialQuery,
  onConfirm,
  onClose,
}: {
  area: Location | null;
  account?: string;
  initialQuery?: string;
  onConfirm: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const searchId = useId();
  const [draft, setDraft] = useState<Location | null>(area);
  const [savedPage, setSavedPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const saved = usePolling<Page<Saved>>(
    account ? `/api/saved-areas?page=${savedPage}` : null,
    account || "public",
  );
  const selectedSaved = saved.data?.items.find((item) => item.id === draft?.id);
  const [recent, setRecent] = useState<Location[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const ids = recentIds(account).filter((id) => id !== area?.id);
    void Promise.allSettled(
      ids.map((id) =>
        api<Location>(
          `/api/locations/${id}`,
          { signal: controller.signal },
          false,
        ),
      ),
    ).then((results) => {
      if (!controller.signal.aborted) {
        setRecent(
          results.flatMap((result) =>
            result.status === "fulfilled" &&
            result.value.verification_status === "verified"
              ? [result.value]
              : [],
          ),
        );
      }
    });
    return () => controller.abort();
  }, [account, area?.id]);

  useEffect(() => {
    if (!dialog.current?.open) {
      dialog.current?.showModal();
      document.getElementById(searchId)?.focus();
    }
  }, [searchId]);

  function trapTab(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], summary",
      ),
    ).filter((node) => node.tabIndex >= 0 && node.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await action();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function updateSaved(item: Saved, label: string, isDefault: boolean) {
    await api(`/api/saved-areas/${item.id}`, {
      method: "PUT",
      body: JSON.stringify({ label, is_default: isDefault }),
    });
    if (isDefault && savedPage !== 1) setSavedPage(1);
    await saved.refresh();
  }

  function requestClose() {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute("data-closing")) return;
    panel.setAttribute("data-closing", "");
    // Keep the native modal and its focus trap active until the CSS exit finishes.
    void Promise.allSettled(
      panel.getAnimations().map((animation) => animation.finished),
    ).then(() => {
      if (panel.isConnected && panel.open) panel.close();
    });
  }

  async function confirm() {
    if (!draft || draft.verification_status !== "verified") return;
    await run(async () => {
      await onConfirm(draft.id);
      rememberArea(draft.id, account);
      requestClose();
    });
  }

  return (
    <dialog
      ref={dialog}
      className="area-drawer"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onKeyDown={trapTab}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div className="area-drawer-content">
        <div className="area-drawer-heading">
          <h2 id={titleId}>{t("এলাকা বদলান")}</h2>
          <Button
            type="button"
            className="btn-ghost"
            aria-label={t("এলাকা নির্বাচন বন্ধ করুন")}
            onClick={requestClose}
          >
            <LuX aria-hidden="true" />
          </Button>
        </div>
        <div className="area-drawer-body">
          <DrawerAreaPicker
            area={draft}
            searchId={searchId}
            selectedAreaId={area?.id}
            initialQuery={initialQuery}
            recent={area ? [area, ...recent].slice(0, 5) : recent}
            onChange={(location) => {
              setDraft(location);
              setError("");
            }}
            savedContent={
              <section
                aria-label={t("সংরক্ষিত এলাকা")}
                className="area-drawer-saved"
              >
                <h3>{t("সংরক্ষিত এলাকা")}</h3>
                {!account ? (
                  <p className="hint">
                    {t("সংরক্ষিত এলাকা দেখতে অ্যাকাউন্টে প্রবেশ করুন।")}
                  </p>
                ) : (
                  <>
                    {saved.loading && !saved.data && (
                      <SkeletonMessage>
                        {t("সংরক্ষিত এলাকা লোড হচ্ছে…")}
                      </SkeletonMessage>
                    )}
                    <ResultRegion
                      busy={saved.loading && !saved.data}
                      className="saved-chip-region"
                      label={t("সংরক্ষিত এলাকার চিপ")}
                    >
                      {saved.loading && !saved.data ? (
                        <div className="area-saved-chips" aria-hidden="true">
                          {[0, 1, 2, 3].map((chip) => (
                            <span key={chip} className="skeleton-chip" />
                          ))}
                        </div>
                      ) : saved.error ? (
                        <p role="status">
                          {t("সংরক্ষিত তালিকা লোড হয়নি।")}{" "}
                          <Button
                            type="button"
                            onClick={() => void saved.refresh()}
                          >
                            {t("আবার চেষ্টা করুন")}
                          </Button>
                        </p>
                      ) : saved.data?.items.length ? (
                        <div className="area-saved-chips">
                          {saved.data.items.map((item) => (
                            <Button
                              key={item.id}
                              type="button"
                              className="btn-outline saved-area-chip"
                              aria-pressed={item.id === draft?.id}
                              disabled={busy}
                              onClick={() => {
                                setDraft(item);
                                setError("");
                              }}
                            >
                              {placeLabel(item.name_bn, item.name_en)}
                              {item.label ? ` · ${item.label}` : ""}
                              {item.is_default ? t(" · ডিফল্ট") : ""}
                              {!item.available ? t(" · এখন অনুপলব্ধ") : ""}
                            </Button>
                          ))}
                        </div>
                      ) : (
                        <p className="hint">
                          {t(
                            "এখনো কোনো এলাকা সংরক্ষণ করা হয়নি। এলাকা বেছে ‘সংরক্ষণ করুন’ চাপুন।",
                          )}
                        </p>
                      )}
                    </ResultRegion>
                  </>
                )}
                {account && (
                  <SavedPager
                    page={savedPage}
                    total={saved.data?.total ?? -1}
                    loading={saved.loading}
                    onChange={setSavedPage}
                  />
                )}
                {selectedSaved && (
                  <div className="area-saved-actions">
                    <Button
                      type="button"
                      className="btn-outline"
                      disabled={
                        busy ||
                        (!selectedSaved.available && !selectedSaved.is_default)
                      }
                      onClick={() =>
                        void run(async () => {
                          await updateSaved(
                            selectedSaved,
                            selectedSaved.label,
                            !selectedSaved.is_default,
                          );
                          setMessage(
                            selectedSaved.is_default
                              ? t("ডিফল্ট সরানো হয়েছে।")
                              : t("ডিফল্ট এলাকা সংরক্ষিত।"),
                          );
                        })
                      }
                    >
                      {selectedSaved.is_default
                        ? t("ডিফল্ট সরান")
                        : t("ডিফল্ট করুন")}
                    </Button>
                    <SavedAreaDetails
                      key={selectedSaved.id}
                      area={selectedSaved}
                      busy={busy}
                      setLabel={(label) =>
                        void run(async () => {
                          await updateSaved(
                            selectedSaved,
                            label,
                            selectedSaved.is_default,
                          );
                          setMessage(t("লেবেল সংরক্ষিত।"));
                        })
                      }
                      remove={() =>
                        void run(async () => {
                          await api(`/api/saved-areas/${selectedSaved.id}`, {
                            method: "DELETE",
                          });
                          await saved.refresh();
                          setMessage(t("সংরক্ষিত এলাকা সরানো হয়েছে।"));
                        })
                      }
                    />
                  </div>
                )}
                {account && draft && !selectedSaved && !saved.loading && (
                  <Button
                    type="button"
                    className="btn-outline"
                    disabled={busy || draft.verification_status !== "verified"}
                    onClick={() =>
                      void run(async () => {
                        const result = await api<{ already_saved: boolean }>(
                          `/api/saved-areas/${draft.id}`,
                          { method: "POST" },
                        );
                        if (savedPage !== 1) setSavedPage(1);
                        await saved.refresh();
                        setMessage(
                          result.already_saved
                            ? t("এলাকাটি আগে থেকেই সংরক্ষিত।")
                            : t("এলাকা সংরক্ষিত।"),
                        );
                      })
                    }
                  >
                    {t("সংরক্ষণ করুন")}
                  </Button>
                )}
              </section>
            }
          />
        </div>
        <div className="area-drawer-footer">
          {error && (
            <p role="alert" className="alert alert-error">
              {t(error)}
            </p>
          )}
          {message && <p role="status">{t(message)}</p>}
          <p aria-live="polite">
            {draft
              ? t("বাছাই: {0}", placeLabel(draft.name_bn, draft.name_en))
              : t("একটি যাচাইকৃত এলাকা বাছুন।")}
          </p>
          {draft?.source_url && (
            <div className="chosen-location">
              <small>{t("প্রশাসনিক পরিচয়:")}{" "}
                <a href={draft.source_url} target="_blank" rel="noopener noreferrer">{t("মূল উৎস ")}</a>
              </small>
            </div>
          )}
          <Button
            type="button"
            className="btn-primary"
            disabled={
              !draft || draft.verification_status !== "verified" || busy
            }
            onClick={() => void confirm()}
          >
            {t("এলাকা নিশ্চিত করুন")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

function SavedAreaDetails({
  area,
  busy,
  setLabel,
  remove,
}: {
  area: Saved;
  busy: boolean;
  setLabel: (value: string) => void;
  remove: () => void;
}) {
  const t = useTranslations();
  const [label, change] = useState(area.label);
  return (
    <details>
      <summary>{t("সংরক্ষিত এলাকার সেটিংস")}</summary>
      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          setLabel(label);
        }}
      >
        <Field label={t("এলাকার সংক্ষিপ্ত নাম")}>
          <TextInput
            value={label}
            onChange={(event) => change(event.target.value)}
            maxLength={60}
            placeholder={t("বাসা / বিশ্ববিদ্যালয়")}
          />
        </Field>
        <div className="inline-actions">
          <Button type="submit" disabled={busy}>
            {t("লেবেল সংরক্ষণ")}
          </Button>
          <Button type="button" disabled={busy} onClick={remove}>
            {t("সরান")}
          </Button>
        </div>
      </form>
    </details>
  );
}
