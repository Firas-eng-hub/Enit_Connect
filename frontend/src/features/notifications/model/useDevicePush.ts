import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import httpClient from '@/shared/api/httpClient';
import { disableDevicePush, enableDevicePush, getDevicePushState, storePushTexts, syncDevicePush, type DevicePushState } from './devicePush';
import type { NotificationRole } from './events';

/** The state of this device and a switch for it. `state` is null while it is being read. */
export function useDevicePush(role: NotificationRole) {
  const [state, setState] = useState<DevicePushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getDevicePushState(role)
      .catch((): DevicePushState => 'unavailable')
      .then((next) => active && setState(next));
    return () => {
      active = false;
    };
  }, [role]);

  const toggle = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (state === 'on') setState(await disableDevicePush(role));
      else {
        const next = await enableDevicePush(role);
        if (next === 'on') await httpClient.patch('/api/auth/preferences', { pushNotifications: true });
        setState(next);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return { state, busy, failed, toggle };
}

/** Once per signed-in page: keeps the device registered, its texts translated, and opens links. */
export function useDevicePushSync(role: NotificationRole | null) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  useEffect(() => {
    if (role) syncDevicePush(role).catch(() => undefined);
  }, [role]);

  useEffect(() => {
    const events = t('notifications.events', { returnObjects: true, skipInterpolation: true });
    storePushTexts({ lang: i18n.language, dir: i18n.dir(), events }).catch(() => undefined);
  }, [t, i18n, i18n.language]);

  useEffect(() => {
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'open' && /^\/(?![/\\])/.test(event.data.url)) navigate(event.data.url);
    };
    worker?.addEventListener('message', onMessage);
    return () => worker?.removeEventListener('message', onMessage);
  }, [navigate]);
}
