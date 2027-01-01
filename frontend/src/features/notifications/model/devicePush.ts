import httpClient from '@/shared/api/httpClient';
import type { NotificationRole } from './events';

/** Notifications on this phone or computer while the site is closed (Web Push, public/sw.js). */
export type DevicePushState = 'on' | 'off' | 'blocked' | 'needs-install' | 'unavailable';

const path = (role: NotificationRole) => `/api/${role}/notifications/push`;

const isSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhones and iPads only offer notifications to sites on the home screen. */
const needsInstall = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.matchMedia?.('(display-mode: standalone)').matches;

const currentSubscription = async () => {
  if (!isSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
};

const serverKey = async (role: NotificationRole): Promise<string | null> =>
  (await httpClient.get(path(role))).data?.key ?? null;

const register = (role: NotificationRole, subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return httpClient.post(path(role), { endpoint, keys });
};

export async function getDevicePushState(role: NotificationRole): Promise<DevicePushState> {
  if (!isSupported()) return needsInstall() ? 'needs-install' : 'unavailable';
  if (!(await serverKey(role))) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await currentSubscription()) ? 'on' : 'off';
}

/** Must run from a click: browsers ignore permission questions nobody asked for. */
export async function enableDevicePush(role: NotificationRole): Promise<DevicePushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const key = await serverKey(role);
  if (!key) return 'unavailable';
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await register(role, subscription);
  return 'on';
}

export async function disableDevicePush(role: NotificationRole): Promise<DevicePushState> {
  const subscription = await currentSubscription();
  if (subscription) {
    await httpClient.delete(path(role), { data: { endpoint: subscription.endpoint } });
    await subscription.unsubscribe();
  }
  return 'off';
}

/** A shared browser belongs to whoever is signed in, so it is registered again for them. */
export async function syncDevicePush(role: NotificationRole) {
  const subscription = await currentSubscription();
  if (subscription) await register(role, subscription);
}

/** The service worker cannot load the translations, so it is given the ones it needs. */
export async function storePushTexts(texts: { lang: string; dir: string; events: unknown }) {
  if (!('caches' in window)) return;
  const cache = await caches.open('enit-push');
  await cache.put('/push-texts', new Response(JSON.stringify(texts)));
}
