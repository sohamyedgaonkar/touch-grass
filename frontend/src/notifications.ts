import { api } from "./api.ts";

const ENABLED_KEY = "tg-notifications";
const PROMPT_DISMISSED_KEY = "tg-notify-prompt-dismissed";
const MUTED_KEY = "tg-muted-chats";

export const notificationsSupported = () => typeof window !== "undefined" && "Notification" in window;
export const pushSupported = () =>
  notificationsSupported() && "serviceWorker" in navigator && "PushManager" in window;

export const notificationsEnabled = () => {
  try {
    return localStorage.getItem(ENABLED_KEY) === "on";
  } catch {
    return false;
  }
};

export const notifyPromptDismissed = () => {
  try {
    return localStorage.getItem(PROMPT_DISMISSED_KEY) === "1";
  } catch {
    return true;
  }
};

export const dismissNotifyPrompt = () => {
  try {
    localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore storage issues.
  }
};

function isChatMuted(chatId?: string): boolean {
  if (!chatId) return false;
  try {
    const list = JSON.parse(localStorage.getItem(MUTED_KEY) ?? "[]") as string[];
    return list.includes(chatId);
  } catch {
    return false;
  }
}

function base64UrlToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration("/sw.js");
    if (existing) return existing;
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

async function ensurePushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await getRegistration();
    if (!reg) return false;
    await navigator.serviceWorker.ready;
    const { publicKey } = await api.pushKey();
    if (!publicKey) return false;

    const existing = await reg.pushManager.getSubscription();
    const sub = existing ?? await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToUint8Array(publicKey),
    });
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
    await api.pushSubscribe({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    });
    return true;
  } catch {
    return false;
  }
}

/** Requests browser notification permission and registers background Web Push when supported. */
export async function enableWebNotifications(): Promise<{
  ok: boolean;
  permission: NotificationPermission | "unsupported";
  pushActive: boolean;
}> {
  if (!notificationsSupported()) {
    return { ok: false, permission: "unsupported", pushActive: false };
  }
  const permission = Notification.permission === "default"
    ? await Notification.requestPermission().catch(() => "denied" as NotificationPermission)
    : Notification.permission;

  if (permission !== "granted") {
    try { localStorage.setItem(ENABLED_KEY, "off"); } catch { /* ignore */ }
    return { ok: false, permission, pushActive: false };
  }

  try {
    localStorage.setItem(ENABLED_KEY, "on");
    localStorage.setItem(PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore storage issues.
  }

  const pushActive = await ensurePushSubscription();
  return { ok: true, permission, pushActive };
}

/** Turns notifications off and removes the browser push subscription from the server. */
export async function disableWebNotifications(): Promise<void> {
  try { localStorage.setItem(ENABLED_KEY, "off"); } catch { /* ignore */ }
  await unsubscribePushSilently();
}

export async function unsubscribePushSilently(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe().catch(() => false);
    await api.pushUnsubscribe(endpoint).catch(() => {});
  } catch {
    // Best-effort cleanup only.
  }
}

/** Keeps an already-enabled browser subscribed on reload / new sessions. */
export async function syncPushSubscription(): Promise<boolean> {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  if (!notificationsEnabled()) return false;
  return ensurePushSubscription();
}

export async function hasActivePushSubscription(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted" || !notificationsEnabled()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    return Boolean(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Shows a privacy-safe local notification (respects per-chat mute and supports click-to-open). */
export async function showMessageNotification(opts: {
  title?: string;
  body?: string;
  chatId?: string;
  force?: boolean;
}): Promise<boolean> {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  if (!opts.force && !notificationsEnabled()) return false;
  if (!opts.force && isChatMuted(opts.chatId)) return false;

  const title = opts.title ?? "Touch Grass";
  const body = opts.body ?? "You have a new message";
  const tag = opts.chatId ? `chat-${opts.chatId}` : opts.force ? "tg-test" : "tg-msg";
  const url = opts.chatId ? `/#/chats/${opts.chatId}` : "/#/chats";

  try {
    const reg = await navigator.serviceWorker?.getRegistration("/sw.js");
    if (reg) {
      await reg.showNotification(title, {
        body,
        icon: "/icon.svg",
        badge: "/icon.svg",
        tag,
        data: { url },
      });
      return true;
    }
  } catch {
    // Fall back to window Notification below.
  }

  try {
    const n = new Notification(title, { body, icon: "/icon.svg", tag });
    n.onclick = () => {
      try { window.focus(); } catch { /* ignore */ }
      if (opts.chatId) location.hash = `/chats/${opts.chatId}`;
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
