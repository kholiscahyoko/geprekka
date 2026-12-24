export interface CommuterNotifPrefs {
  alightAlert: boolean;
  departureAlert: boolean;
  tapOutAlert: boolean;
}

export interface PwaNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

const PREFS_STORAGE_KEY = 'geprekka_notif_prefs_v1';
const PREFS_EVENT = 'geprekka:notif-prefs-updated';

export const DEFAULT_NOTIF_PREFS: CommuterNotifPrefs = {
  alightAlert: true,
  departureAlert: true,
  tapOutAlert: true,
};

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function loadNotifPrefs(): CommuterNotifPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIF_PREFS;
    const parsed = JSON.parse(raw) as Partial<CommuterNotifPrefs>;
    return {
      alightAlert:
        typeof parsed.alightAlert === 'boolean'
          ? parsed.alightAlert
          : DEFAULT_NOTIF_PREFS.alightAlert,
      departureAlert:
        typeof parsed.departureAlert === 'boolean'
          ? parsed.departureAlert
          : DEFAULT_NOTIF_PREFS.departureAlert,
      tapOutAlert:
        typeof parsed.tapOutAlert === 'boolean'
          ? parsed.tapOutAlert
          : DEFAULT_NOTIF_PREFS.tapOutAlert,
    };
  } catch {
    return DEFAULT_NOTIF_PREFS;
  }
}

export function saveNotifPrefs(next: CommuterNotifPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(PREFS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeNotifPrefs(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFS_STORAGE_KEY) listener();
  };
  window.addEventListener(PREFS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PREFS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function sendPwaNotification(
  payload: PwaNotificationPayload
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { vibrate?: number[] } = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag ?? 'geprekka-commuter-alert',
    vibrate: [180, 90, 180],
    data: { url: payload.url ?? '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fall through to standard Notification API
  }

  try {
    new Notification(payload.title, {
      body: options.body,
      icon: options.icon,
      tag: options.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification(): Promise<boolean> {
  return sendPwaNotification({
    title: 'Si Geprek · Pengingat KRL Aktif!',
    body: 'Siap-siap! Geprekka akan mengingatkan 1 stasiun sebelum turun dan saat Tap Out XP terbuka.',
    tag: 'geprekka-test-alert',
    url: '/',
  });
}
