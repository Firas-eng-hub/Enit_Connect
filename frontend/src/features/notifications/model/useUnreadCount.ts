import { useCallback, useEffect, useRef, useState } from 'react';
import { useSSENotifications } from '@/hooks/useSSENotifications';
import httpClient from '@/shared/api/httpClient';
import { NOTIFICATIONS_NEW_EVENT, NOTIFICATIONS_REFRESH_EVENT, type NotificationRole } from './events';

const CHECK_EVERY_MS = 2 * 60 * 1000;
/** Coming back to the tab checks again, but not more often than this. */
const FRESH_MS = 30 * 1000;
/** A tab nobody touches stops asking, so that the free database can go to sleep. */
const IDLE_AFTER_MS = 10 * 60 * 1000;

/**
 * The number on the bell. New notifications arrive through the live stream or a push message.
 * Where neither works the count is checked now and then, only while somebody uses the tab.
 */
export function useUnreadCount(role: NotificationRole | null) {
  const [count, setCount] = useState(0);
  const checkedAt = useRef(0);
  const live = useRef(false);

  const check = useCallback(async () => {
    if (!role) return;
    checkedAt.current = Date.now();
    try {
      const response = await httpClient.get(`/api/${role}/notifications/unread-count`);
      setCount(response.data?.count ?? 0);
    } catch {
      // Keep the last number; the next check corrects it.
    }
  }, [role]);

  const announce = useCallback(() => {
    void check();
    window.dispatchEvent(new Event(NOTIFICATIONS_NEW_EVENT));
  }, [check]);

  const { connected } = useSSENotifications({ role: role ?? 'student', enabled: Boolean(role), onNotification: announce });
  useEffect(() => {
    live.current = connected;
  }, [connected]);

  useEffect(() => {
    if (!role) return;
    let usedAt = Date.now();
    const isVisible = () => document.visibilityState === 'visible';
    const checkIfStale = () => {
      if (isVisible() && Date.now() - checkedAt.current > FRESH_MS) void check();
    };
    const onUse = () => {
      const wasIdle = Date.now() - usedAt > IDLE_AFTER_MS;
      usedAt = Date.now();
      if (wasIdle) checkIfStale();
    };
    const onVisible = () => {
      usedAt = Date.now();
      checkIfStale();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'notification') announce();
    };

    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request answers
    void check();
    const timer = window.setInterval(() => {
      if (isVisible() && !live.current && Date.now() - usedAt <= IDLE_AFTER_MS) void check();
    }, CHECK_EVERY_MS);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, check);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pointermove', onUse, { passive: true });
    window.addEventListener('pointerdown', onUse, { passive: true });
    window.addEventListener('keydown', onUse);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, check);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pointermove', onUse);
      window.removeEventListener('pointerdown', onUse);
      window.removeEventListener('keydown', onUse);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [role, check, announce]);

  return count;
}
