import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Check, Trash2 } from 'lucide-react';
import httpClient from '@/shared/api/httpClient';
import { cn, formatDateTime, formatDate } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';
import { NOTIFICATIONS_NEW_EVENT, NOTIFICATIONS_REFRESH_EVENT, type NotificationRole } from './model/events';
import { useDevicePush } from './model/useDevicePush';

interface Notification {
    id: string;
    type: 'success' | 'info' | 'warning';
    title: string;
    message: string;
    createdAt?: string;
    read: boolean;
    /** `key` and `params` pick the translated text; `link` is the page it is about. */
    extra?: { key?: string; params?: Record<string, string>; link?: string };
}

const MARKERS = { success: 'bg-success-500', warning: 'bg-warning-500', info: 'bg-primary-400' };

export function NotificationsPageShared({ role }: { role: NotificationRole }) {
    const apiBase = `/api/${role}`;
    const { t } = useTranslation();
    const device = useDevicePush(role);
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async (notifyTopbar = true) => {
        setError(null);
        try {
            const response = await httpClient.get(`${apiBase}/notifications`);
            setNotifications(response.data);
            if (notifyTopbar) window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
        } catch {
            setError(t('common.error'));
        } finally {
            setLoading(false);
        }
    }, [apiBase, t]);

    useEffect(() => {
        refresh();
        const handleNew = () => refresh(false);
        window.addEventListener(NOTIFICATIONS_NEW_EVENT, handleNew);
        return () => window.removeEventListener(NOTIFICATIONS_NEW_EVENT, handleNew);
    }, [refresh]);

    /** Shown at once; a failed request is corrected by the next load. */
    const settle = async (request: Promise<unknown>) => {
        await request.catch(() => undefined);
        window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
    };

    const markRead = (id: string) => {
        setNotifications((list) => list.map((entry) => (entry.id === id ? { ...entry, read: true } : entry)));
        return settle(httpClient.patch(`${apiBase}/notifications/${id}/read`));
    };

    const remove = (id: string) => {
        setNotifications((list) => list.filter((entry) => entry.id !== id));
        return settle(httpClient.delete(`${apiBase}/notifications/${id}`));
    };

    const markAllRead = () => {
        setNotifications((list) => list.map((entry) => ({ ...entry, read: true })));
        return settle(httpClient.patch(`${apiBase}/notifications/read-all`));
    };

    const clearAll = () => {
        setNotifications([]);
        return settle(httpClient.delete(`${apiBase}/notifications`));
    };

    const unreadCount = notifications.filter((entry) => !entry.read).length;

    const text = ({ extra, title, message }: Notification) => {
        if (!extra?.key) return { title, message };
        const values = { ...extra.params };
        if (values.day) values.day = formatDate(values.day);
        return {
            title: t(`notifications.events.${extra.key}.title`, { ...values, defaultValue: title }),
            message: t(`notifications.events.${extra.key}.message`, { ...values, defaultValue: message }),
        };
    };

    return (
        <div>
            <PageHeader
                title={t('notifications.title')}
                description={unreadCount > 0 ? t('notifications.unread', { count: unreadCount }) : t('notifications.allCaughtUp')}
                actions={
                    notifications.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {unreadCount > 0 && (
                                <Button variant="secondary" size="sm" onClick={markAllRead}>{t('notifications.markAllRead')}</Button>
                            )}
                            <Button variant="ghost" size="sm" onClick={clearAll}>{t('notifications.clearAll')}</Button>
                        </div>
                    )
                }
            />
            {device.state === 'off' && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 sm:px-5">
                    <p className="text-sm text-body">{device.failed ? t('common.error') : t('notifications.device.invite')}</p>
                    <Button size="sm" onClick={device.toggle} disabled={device.busy}>{t('notifications.device.turnOn')}</Button>
                </div>
            )}
            <PageState
                loading={loading}
                error={error}
                onRetry={refresh}
                isEmpty={notifications.length === 0}
                empty={
                    <div className="rounded-lg border border-line bg-surface">
                        <EmptyState title={t('notifications.noNotifications')} description={t('notifications.noNotificationsDesc')} />
                    </div>
                }
            >
                <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                    {notifications.map((notification) => {
                        const { title, message } = text(notification);
                        // Pages of this app only: "//host" would leave it.
                        const link = /^\/(?!\/)/.test(notification.extra?.link ?? '') ? notification.extra!.link! : null;
                        const { id, read } = notification;
                        return (
                            <li key={id} className="relative flex items-start gap-3 px-4 py-4 hover:bg-canvas sm:px-5">
                                <span
                                    aria-hidden="true"
                                    className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', read ? 'bg-neutral-200' : (MARKERS[notification.type] ?? MARKERS.info))}
                                />
                                <div className="min-w-0 flex-1">
                                    <h2 className={cn('break-words text-base md:text-base', read && 'font-medium text-body')}>
                                        {link ? (
                                            // The link covers the whole row; the buttons sit above it.
                                            <Link to={link} onClick={() => !read && markRead(id)} className="after:absolute after:inset-0">
                                                {title}
                                            </Link>
                                        ) : (
                                            title
                                        )}
                                        {!read && <span className="sr-only"> ({t('common.new')})</span>}
                                    </h2>
                                    <p className="mt-0.5 break-words text-sm text-body">{message}</p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {notification.createdAt ? formatDateTime(notification.createdAt) : t('common.justNow')}
                                    </p>
                                </div>
                                <div className="relative flex shrink-0 gap-1">
                                    {!read && (
                                        <button
                                            type="button"
                                            onClick={() => markRead(id)}
                                            aria-label={t('notifications.markAsRead')}
                                            title={t('notifications.markAsRead')}
                                            className="flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-200 hover:text-ink"
                                        >
                                            <Check className="h-4 w-4" aria-hidden="true" />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => remove(id)}
                                        aria-label={t('common.delete')}
                                        title={t('common.delete')}
                                        className="flex h-9 w-9 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-200 hover:text-danger-600"
                                    >
                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </PageState>
        </div>
    );
}
