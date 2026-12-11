"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../client";
import { useTranslations } from "../language";
import { usePolling } from "../polling";
import {
  disableDevicePush,
  enableDevicePush,
  localPushEnabled,
  pushChanged,
  verifyDevicePush,
} from "../push-alerts";
import { Badge, Button, Card } from "./ui";

const changed = "gridwatch-browser-alert-settings";
const settingKey = (id: string) => "gridwatch-alerts-enabled:" + id;
const seenKey = (id: string) => "gridwatch-alerts-seen:" + id;

function enabledAt(id: string) {
  try {
    return localStorage.getItem(settingKey(id)) || "";
  } catch {
    return "";
  }
}

function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener(changed, fn);
  window.addEventListener(pushChanged, fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener(changed, fn);
    window.removeEventListener(pushChanged, fn);
  };
}

function useBrowserEnabled(id: string) {
  return useSyncExternalStore(
    subscribe,
    () => enabledAt(id),
    () => "",
  );
}

type AlertInbox = {
  items: {
    id: string;
    created_at: string;
    read_at: string | null;
    is_demo: boolean;
    kinds: string[];
  }[];
};

export function BrowserAlertListener({ userId }: { userId: string }) {
  const t = useTranslations();
  const since = useBrowserEnabled(userId);
  const remote = useSyncExternalStore(
    subscribe,
    () => localPushEnabled(userId),
    () => false,
  );
  const inbox = usePolling<AlertInbox>(
    since && !remote ? "/api/notifications?page=1" : null,
    userId,
  );
  const items = inbox.data?.items;
  useEffect(() => {
    if (
      !since ||
      remote ||
      !items ||
      inbox.stale ||
      document.hidden ||
      typeof Notification === "undefined"
    )
      return;
    let active = true;
    const cancel = () => {
      active = false;
    };
    window.addEventListener("gridwatch-session-ended", cancel);
    async function deliver() {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (
        !active ||
        document.hidden ||
        enabledAt(userId) !== since ||
        Notification.permission !== "granted"
      )
        return;
      let seen: string[];
      try {
        const stored = JSON.parse(
          localStorage.getItem(seenKey(userId)) || "[]",
        );
        seen = Array.isArray(stored)
          ? stored.filter((id) => typeof id === "string")
          : [];
      } catch {
        return;
      }
      for (const item of [...items!].reverse()) {
        if (
          !active ||
          enabledAt(userId) !== since ||
          Notification.permission !== "granted"
        )
          return;
        if (
          item.is_demo ||
          item.read_at ||
          seen.includes(item.id) ||
          !(Date.parse(item.created_at) >= Date.parse(since)) ||
          !item.kinds.some(
            (kind) => kind === "new_notice" || kind === "time_changed",
          )
        )
          continue;
        seen.push(item.id);
        try {
          localStorage.setItem(
            seenKey(userId),
            JSON.stringify(seen.slice(-200)),
          );
        } catch {
          return;
        }
        const options = {
          body: t("নতুন বিদ্যুৎ নোটিশ এসেছে। বিস্তারিত দেখুন।"),
          tag: "gridwatch-" + item.id,
          data: { gridwatchAlert: true },
        };
        try {
          if (registration) {
            await registration.showNotification("GridWatch BD", options);
          } else {
            const note = new Notification("GridWatch BD", options);
            note.onclick = () => {
              window.location.assign("/notifications");
            };
          }
        } catch {
          // Browser permission or OS policy can prevent delivery; the inbox remains available.
        }
      }
    }
    if (navigator.locks) {
      void navigator.locks
        .request("gridwatch-alerts:" + userId, deliver)
        .catch(() => {});
    } else {
      void deliver().catch(() => {});
    }
    return () => {
      active = false;
      window.removeEventListener("gridwatch-session-ended", cancel);
    };
  }, [items, inbox.stale, since, userId, t, remote]);
  return null;
}

type EmailStatus = { configured: boolean; enabled: boolean; pending: boolean };
const emailPath = "/api/alert-channels/email";

export function AlertChannels({ userId }: { userId: string }) {
  const t = useTranslations();
  const browser = useBrowserEnabled(userId);
  const email = usePolling<EmailStatus>(emailPath, userId);
  const push = usePolling<{ configured: boolean; public_key: string | null }>(
    "/api/alert-channels/push",
    userId,
  );
  const remote = useSyncExternalStore(
    subscribe,
    () => localPushEnabled(userId),
    () => false,
  );
  useEffect(() => {
    if (push.data?.configured || localPushEnabled(userId))
      void verifyDevicePush(userId).catch(() => {});
  }, [userId, push.data?.configured]);
  const [busy, setBusy] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function toggleBrowser() {
    setError("");
    setMessage("");
    setBusy("browser");
    try {
      if (browser) {
        localStorage.removeItem(settingKey(userId));
      } else {
        if (typeof Notification === "undefined")
          throw new Error(t("এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয়।"));
        const permission = await Notification.requestPermission();
        if (permission !== "granted")
          throw new Error(t("ব্রাউজারের নোটিফিকেশন অনুমতি পাওয়া যায়নি।"));
        localStorage.setItem(settingKey(userId), new Date().toISOString());
      }
      window.dispatchEvent(new Event(changed));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function togglePush() {
    setBusy("push");
    setError("");
    setMessage("");
    try {
      if (remote) await disableDevicePush(userId);
      else if (push.data?.public_key)
        await enableDevicePush(userId, push.data.public_key);
    } catch (cause) {
      setError(t((cause as Error).message));
    } finally {
      setBusy("");
    }
  }

  async function emailAction(action: "request" | "confirm" | "disable") {
    setBusy("email");
    setError("");
    setMessage("");
    try {
      await api(action === "disable" ? emailPath : emailPath + "/" + action, {
        method: action === "disable" ? "DELETE" : "POST",
        ...(action === "confirm"
          ? { body: JSON.stringify({ code: code.trim() }) }
          : {}),
      });
      await email.refresh();
      if (action !== "request") setCode("");
      setMessage(
        t(
          action === "request"
            ? "যাচাই কোড ইমেইলে পাঠানো হয়েছে।"
            : action === "confirm"
              ? "ইমেইল নোটিফিকেশন চালু হয়েছে।"
              : "ইমেইল নোটিফিকেশন বন্ধ হয়েছে।",
        ),
      );
    } catch (cause) {
      setError((cause as Error).message);
      await email.refresh();
    } finally {
      setBusy("");
    }
  }

  return (
    <Card title={t("ব্রাউজার ও ইমেইল নোটিফিকেশন")}>
      <div className="notification-switches">
        <Button
          type="button"
          className="btn-outline notification-switch"
          role="switch"
          aria-label={t("ব্রাউজার নোটিফিকেশন")}
          aria-checked={!!browser}
          disabled={!!busy}
          onClick={() => void toggleBrowser()}
        >
          <span>{t("ব্রাউজার নোটিফিকেশন")}</span>
          <Badge>{browser ? t("চালু") : t("বন্ধ")}</Badge>
        </Button>
        <p>
          {t(
            "এই ডিভাইসে সাইট খোলা থাকলে নতুন নোটিশের বার্তা পাবেন। সাইট বন্ধ থাকলে বার্তা আসবে না।",
          )}
        </p>
        <Button
          type="button"
          className="btn-outline notification-switch"
          role="switch"
          aria-label={t("ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন")}
          aria-checked={remote}
          disabled={!!busy || (!remote && !push.data?.configured)}
          onClick={() => void togglePush()}
        >
          <span>{t("ব্যাকগ্রাউন্ড পুশ নোটিফিকেশন")}</span>
          <Badge>{remote ? t("চালু") : t("বন্ধ")}</Badge>
        </Button>
        <p>
          {t(
            "চালু করলে সমর্থিত ডিভাইসে সাইট বন্ধ থাকলেও নতুন যাচাইকৃত ঘোষণার বার্তা পাওয়া যেতে পারে।",
          )}
        </p>
        {push.data && !push.data.configured && (
          <p>{t("পুশ নোটিফিকেশন সেবা এখনো চালু করা হয়নি।")}</p>
        )}
        <Button
          type="button"
          className="btn-outline notification-switch"
          role="switch"
          aria-label={t("ইমেইল নোটিফিকেশন")}
          aria-checked={!!email.data?.enabled}
          disabled={
            !!busy ||
            !email.data ||
            (!email.data.configured && !email.data.enabled)
          }
          onClick={() =>
            void emailAction(email.data?.enabled ? "disable" : "request")
          }
        >
          <span>{t("ইমেইল নোটিফিকেশন")}</span>
          <Badge>{email.data?.enabled ? t("চালু") : t("বন্ধ")}</Badge>
        </Button>
        {email.data && !email.data.configured && (
          <p>{t("ইমেইল সেবা এখনো চালু করা হয়নি।")}</p>
        )}
        {email.data?.configured && !email.data.enabled && (
          <p>{t("চালু করতে নিবন্ধিত ইমেইলে পাঠানো কোড যাচাই করুন।")}</p>
        )}
        {email.data?.configured &&
          email.data.pending &&
          !email.data.enabled && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void emailAction("confirm");
              }}
            >
              <label>
                {t("ইমেইল যাচাই কোড")}
                <input
                  className="input"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  maxLength={100}
                  required
                />
              </label>
              <div className="inline-actions">
                <Button
                  type="submit"
                  className="btn-primary"
                  disabled={!!busy || code.trim().length < 20}
                >
                  {t("কোড যাচাই করুন")}
                </Button>
                <Button
                  type="button"
                  className="btn-outline"
                  disabled={!!busy}
                  onClick={() => void emailAction("disable")}
                >
                  {t("বাতিল করুন")}
                </Button>
              </div>
            </form>
          )}
      </div>
      {(error || email.error) && (
        <p role="alert" className="alert alert-error">
          {error || email.error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </Card>
  );
}
