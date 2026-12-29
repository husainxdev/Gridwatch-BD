"use client";

import { filterInbox, type ReadFilter } from "./inbox-filter";
import { useLanguage, usePlaceLabel, useTranslations } from "./language";

import { useEffect, useState } from "react";
import { formatNumber } from "./bangla";
import { api, shortTime } from "./client";
import type { Notice, Page } from "./evidence-types";
import { LuBell, LuCheck, LuClock, LuMapPin } from "./icons";
import { Link } from "./navigation";
import { usePolling } from "./polling";
import { useSelectedArea } from "./selected-area";
import { useSession } from "./session";
import { RequireUser } from "./pages";
import { AreaPageBanner } from "./components/AreaControl";
import { NoticeProvenance } from "./components/NoticeEvidence";
import { SkeletonLine, SkeletonMessage } from "./components/Skeleton";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageBanner,
  PageHeading,
  Surface,
} from "./components/ui";

const reasons = {
  new_notice: "নতুন যাচাইকৃত নোটিশ",
  time_changed: "ঘোষিত সময় বদলেছে",
  task_clash: "সংরক্ষিত কাজের সঙ্গে সংঘাত",
};
type Kind = keyof typeof reasons;
type Preferences = Record<Kind, boolean>;
type Inbox = Page<{
  id: string;
  notice_id: string;
  location_name: string;
  notice_title: string;
  kinds: Kind[];
  is_demo: boolean;
  created_at: string;
  read_at: string | null;
}> & { unread: number };

function useUnread(userId: string) {
  return usePolling<{ unread: number }>("/api/notifications/unread", userId);
}

export function NotificationBell({ userId }: { userId: string }) {
  const t = useTranslations();
  const count = useUnread(userId).data?.unread ?? 0;
  return (
    <ButtonLink
      className="btn-ghost notification-bell"
      to="/notifications"
      aria-label={
        count
          ? t("নোটিফিকেশন, {0}টি অপঠিত", formatNumber(count))
          : t("নোটিফিকেশন")
      }
    >
      <LuBell aria-hidden="true" />
      {count > 0 && (
        <span aria-hidden="true" className="notification-count">
          {count > 99 ? t("৯৯+") : formatNumber(count)}
        </span>
      )}
    </ButtonLink>
  );
}

function NotificationSkeleton() {
  const t = useTranslations();
  return (
    <Surface className="notification-skeleton" aria-busy="true">
      <SkeletonMessage>{t("নোটিফিকেশনের তথ্য লোড হচ্ছে…")}</SkeletonMessage>
      <SkeletonLine width="medium" />
      <SkeletonLine />
      <SkeletonLine width="short" />
    </Surface>
  );
}

export function NotificationsPage() {
  const placeLabel = usePlaceLabel();
  const t = useTranslations();
  const { user } = useSession();
  const userId = user!.id;
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const inbox = usePolling<Inbox>(`/api/notifications?page=${page}`, userId);
  const unread = useUnread(userId);

  const [filter, setFilter] = useState<ReadFilter>("all");
  const en = useLanguage().locale === "en";
  const messages = inbox.data?.items ?? [];
  const shown = filterInbox(messages, filter);
  const inboxUnread = inbox.data?.unread;
  const badgeUnread = unread.data?.unread;
  const refreshBadge = unread.refresh;
  useEffect(() => {
    if (inboxUnread !== undefined && inboxUnread !== badgeUnread) {
      void refreshBadge();
    }
  }, [inboxUnread, badgeUnread, refreshBadge]);

  async function mark(id?: string) {
    setBusy(id ?? "all");
    setError("");
    try {
      await api(
        id ? `/api/notifications/${id}/read` : "/api/notifications/read-all",
        { method: "POST" },
      );
      await Promise.all([inbox.refresh(), unread.refresh()]);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <PageBanner>
        <p className="eyebrow">{t("আমার বার্তা")}</p>
        <PageHeading>{t("নোটিফিকেশন")}</PageHeading>
      </PageBanner>
      <div className="notification-toolbar">
        <ButtonLink className="btn-outline" to="/notifications/settings">
          {t("এলাকার নোটিফিকেশন সেটিংস")}
        </ButtonLink>
        <Button
          className="btn-primary"
          type="button"
          disabled={!!busy || !(inboxUnread ?? badgeUnread)}
          onClick={() => void mark()}
        >
          <LuCheck aria-hidden="true" />
          {t(" সব পড়া হিসেবে চিহ্নিত করুন")}
        </Button>
      </div>
      {(error || inbox.error) && (
        <p className="alert alert-error" role="alert">
          {error || inbox.error}
        </p>
      )}
      {inbox.error && (
        <Button type="button" onClick={() => void inbox.refresh()}>
          {en ? "Retry" : "আবার চেষ্টা করুন"}
        </Button>
      )}
      {inbox.loading && <NotificationSkeleton />}
      {!!messages.length && (
        <fieldset className="inbox-filter">
          <legend>{en ? "On this page" : "এই পাতায়"}</legend>
          {(["all", "unread", "read"] as const).map((key, i) => (
            <button
              type="button"
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {(en ? ["All", "Unread", "Read"] : ["সব", "অপঠিত", "পঠিত"])[i]} ·{" "}
              {filterInbox(messages, key).length.toLocaleString(
                en ? "en" : "bn",
              )}
            </button>
          ))}
        </fieldset>
      )}
      {!!messages.length && !shown.length && (
        <p role="status">
          {en
            ? "No matching messages on this page."
            : "এই পাতায় এই ধরনের কোনো বার্তা নেই।"}
        </p>
      )}
      {!inbox.loading && !inbox.error && !inbox.data?.items.length && (
        <Card title={t("নতুন কোনো বার্তা নেই")}>
          <p>
            {t(
              "নির্বাচিত এলাকার নোটিশ ও সংরক্ষিত কাজের সংঘাতের খবর এখানে পাবেন।",
            )}
          </p>
        </Card>
      )}
      {!!shown.length && (
        <ul className="notification-list">
          {shown.map((item) => (
            <li key={item.id}>
              <Surface
                as="article"
                className={`notification-item${item.read_at ? "" : " notification-unread"}`}
              >
                <div className="inline-actions">
                  {item.kinds.map((kind) => (
                    <Badge key={kind}>{t(reasons[kind])}</Badge>
                  ))}
                  {item.is_demo && <Badge>{t("নমুনা")}</Badge>}
                  {!item.read_at && <Badge>{t("অপঠিত")}</Badge>}
                </div>
                <h2>
                  <Link to={`/notifications/${item.id}/notice`}>
                    {item.notice_title}
                  </Link>
                </h2>
                <p className="notification-meta">
                  <span>
                    <LuMapPin aria-hidden="true" />{" "}
                    {placeLabel(item.location_name)}
                  </span>
                  <span>
                    <LuClock aria-hidden="true" />{" "}
                    <time dateTime={item.created_at}>
                      {shortTime(item.created_at)}
                    </time>
                  </span>
                </p>
                {!item.read_at && (
                  <Button
                    type="button"
                    className="btn-outline"
                    disabled={!!busy}
                    onClick={() => void mark(item.id)}
                  >
                    {t("পড়া হিসেবে চিহ্নিত করুন")}
                  </Button>
                )}
              </Surface>
            </li>
          ))}
        </ul>
      )}
      {!inbox.loading &&
        (page > 1 ||
          (inbox.data?.total ?? 0) > (inbox.data?.page_size ?? 20)) && (
          <nav className="pager" aria-label={t("নোটিফিকেশনের পৃষ্ঠা")}>
            <Button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t("আগের পৃষ্ঠা")}
            </Button>
            <span>
              {t("পৃষ্ঠা ")}
              {formatNumber(page)}
            </span>
            <Button
              type="button"
              disabled={
                page * (inbox.data?.page_size ?? 20) >= (inbox.data?.total ?? 0)
              }
              onClick={() => setPage(page + 1)}
            >
              {t("পরের পৃষ্ঠা")}
            </Button>
          </nav>
        )}
    </>
  );
}

function AreaNotificationSettings({
  areaId,
  userId,
}: {
  areaId: string;
  userId: string;
}) {
  const t = useTranslations();
  const path = `/api/notifications/settings/${areaId}`;
  const settings = usePolling<Preferences>(path, userId);
  const [draft, setDraft] = useState<Preferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const values = draft ?? settings.data;
  async function save() {
    if (!values) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await api(path, { method: "PUT", body: JSON.stringify(values) });
      await settings.refresh();
      setDraft(null);
      setMessage(t("এই এলাকার সেটিংস সংরক্ষিত হয়েছে।"));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (settings.loading) return <NotificationSkeleton />;
  return (
    <Card title={t("কোন খবর পেতে চান")}>
      {(settings.error || error) && (
        <p className="alert alert-error" role="alert">
          {error || settings.error}
        </p>
      )}
      {values && (
        <>
          <div className="notification-switches">
            {(Object.keys(reasons) as Kind[]).map((kind) => (
              <Button
                key={kind}
                type="button"
                className="btn-outline notification-switch"
                role="switch"
                aria-label={t(reasons[kind])}
                aria-checked={values[kind]}
                disabled={busy}
                onClick={() => {
                  setDraft({ ...values, [kind]: !values[kind] });
                  setMessage("");
                }}
              >
                <span>{t(reasons[kind])}</span>
                <Badge>{values[kind] ? t("চালু") : t("বন্ধ")}</Badge>
              </Button>
            ))}
          </div>
          <Button
            type="button"
            className="btn-primary"
            disabled={busy || draft === null}
            onClick={() => void save()}
          >
            {t("সেটিংস সংরক্ষণ করুন")}
          </Button>
        </>
      )}
      {message && <p role="status">{t(message)}</p>}
    </Card>
  );
}

export function NotificationSettingsPage() {
  const t = useTranslations();
  const { user } = useSession();
  const selection = useSelectedArea();
  return (
    <>
      <AreaPageBanner section={t("আমার বার্তা")}>
        <PageHeading>{t("নোটিফিকেশন সেটিংস")}</PageHeading>
      </AreaPageBanner>
      <ButtonLink className="btn-outline" to="/notifications">
        {t("নোটিফিকেশন দেখুন")}
      </ButtonLink>

      {selection.loading ? (
        <NotificationSkeleton />
      ) : selection.area ? (
        <AreaNotificationSettings
          key={selection.area.id}
          areaId={selection.area.id}
          userId={user!.id}
        />
      ) : (
        <EmptyState title={t("এলাকা বেছে নিন")}>
          {t("প্রতি এলাকার সেটিংস আলাদাভাবে সংরক্ষিত হয়।")}
        </EmptyState>
      )}
      <Card title={t("সাইটের বাইরের বার্তা")}>
        <ul>
          <li>{t("হোয়াটসঅ্যাপ · পরিকল্পনায়")}</li>
          <li>{t("মেসেঞ্জার · পরিকল্পনায়")}</li>
          <li>{t("এসএমএস · পরীক্ষামূলক পরিকল্পনা")}</li>
        </ul>
        <p>
          {t(
            "এই চ্যানেলগুলোর নিবন্ধন চালু হলে এখানে সম্মতি দিয়ে বাছতে পারবেন। আপাতত সাইটের বার্তার সেটিংস ব্যবহার করুন।",
          )}
        </p>
      </Card>
    </>
  );
}

export function NotificationNoticePage({ id }: { id: string }) {
  return (
    <RequireUser>
      <NotificationNoticeDetail id={id} />
    </RequireUser>
  );
}

function NotificationNoticeDetail({ id }: { id: string }) {
  const t = useTranslations();
  const userId = useSession().user!.id;
  const notice = usePolling<Notice>(
    `/api/notifications/${encodeURIComponent(id)}/notice`,
    userId,
  );
  return (
    <>
      <ButtonLink className="btn-outline" to="/notices">
        {t("প্রকাশিত নোটিশগুলো দেখুন")}
      </ButtonLink>
      {notice.loading && <NotificationSkeleton />}
      {notice.error && (
        <EmptyState
          title={
            notice.status === 404
              ? t("নোটিশটি এখন প্রকাশিত নেই")
              : t("নোটিশের তথ্য আনা যায়নি")
          }
        >
          {t("প্রকাশিত তালিকা থেকে সর্বশেষ নোটিশ দেখুন।")}
        </EmptyState>
      )}
      {notice.data && (
        <Card
          title={notice.data.title}
          headingLevel={1}
          className="notification-notice"
        >
          <NoticeProvenance notice={notice.data} />
          {notice.data.body && (
            <p className="notification-notice-body">{notice.data.body}</p>
          )}
        </Card>
      )}
    </>
  );
}
