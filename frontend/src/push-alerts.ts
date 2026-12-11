import { api } from "./client";

const pushPath = "/api/alert-channels/push";
const storageKey = (userId: string) => "gridwatch-push-enabled:" + userId;
export const pushChanged = "gridwatch-push-changed";

export function localPushEnabled(userId: string) {
  try {
    return localStorage.getItem(storageKey(userId)) === "1";
  } catch {
    return false;
  }
}

function saveLocal(userId: string, enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(storageKey(userId), "1");
    else localStorage.removeItem(storageKey(userId));
  } finally {
    window.dispatchEvent(new Event(pushChanged));
  }
}

async function registration() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return null;
  return navigator.serviceWorker.getRegistration();
}

export async function verifyDevicePush(userId: string) {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) {
    saveLocal(userId, false);
    return false;
  }
  const result = await api<{ enabled: boolean }>(pushPath + "/status", {
    method: "POST",
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  saveLocal(userId, result.enabled);
  return result.enabled;
}

export async function enableDevicePush(userId: string, publicKey: string) {
  if (typeof Notification === "undefined" || !("PushManager" in window))
    throw new Error("এই ব্রাউজারে পুশ সমর্থিত নয়।");
  if ((await Notification.requestPermission()) !== "granted")
    throw new Error("ব্রাউজারের নোটিফিকেশন অনুমতি পাওয়া যায়নি।");
  const reg = await registration();
  if (!reg?.active) throw new Error("পাতাটি আবার খুলে চেষ্টা করুন।");
  const key = Uint8Array.from(
    atob(
      publicKey
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(publicKey.length / 4) * 4, "="),
    ),
    (c) => c.charCodeAt(0),
  );
  let sub = await reg.pushManager.getSubscription();
  let created = false;
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    created = true;
  }
  try {
    const info = sub.toJSON();
    await api(pushPath + "/subscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint: sub.endpoint, keys: info.keys }),
    });
    saveLocal(userId, true);
  } catch (error) {
    if (created) await sub.unsubscribe().catch(() => {});
    throw error;
  }
}

export async function disableDevicePush(userId: string) {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    // Both the server consent and device delivery must be disabled.
    let serverRemoved = false;
    try {
      await api(pushPath + "/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      serverRemoved = true;
    } catch {
      // A device unsubscribe can still stop delivery when the API is unreachable.
    }
    const removed = await sub.unsubscribe().catch(() => false);
    if (!removed && !serverRemoved)
      throw new Error("পুশ বন্ধ করা যায়নি। আবার চেষ্টা করুন।");
  }
  saveLocal(userId, false);
}
