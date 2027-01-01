import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import httpClient from '@/shared/api/httpClient';
import { NOTIFICATIONS_REFRESH_EVENT, type NotificationRole } from './model/events';
import { useDevicePush } from './model/useDevicePush';
import { Switch } from './ui/Switch';

interface Preferences {
  emailNotifications: boolean;
  /** What this account can hear about, and the ones that are switched off. */
  topics: string[];
  muted: string[];
}

/** The notifications card of every settings page. Each change is saved at once. */
export function NotificationSettings({ role }: { role: NotificationRole }) {
  const { t } = useTranslation();
  const device = useDevicePush(role);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  const load = useCallback(async () => {
    try {
      setPreferences((await httpClient.get('/api/auth/preferences')).data.notifications);
    } catch {
      setStatus('failed');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request answers
    void load();
  }, [load]);

  const save = async (patch: Partial<Pick<Preferences, 'emailNotifications' | 'muted'>>) => {
    setStatus('saving');
    try {
      setPreferences((await httpClient.patch('/api/auth/preferences', patch)).data.notifications);
      setStatus('saved');
      window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
    } catch {
      setStatus('failed');
    }
  };

  const topicLabel = (topic: string) =>
    topic === 'news'
      ? t('notifications.settings.news')
      : t('notifications.settings.offers', { type: t(`offers.typeLabels.${topic.replace('offer:', '')}`) });
  const deviceHint = device.state && device.state !== 'on' && device.state !== 'off' ? device.state : 'hint';

  return (
    <section aria-labelledby="notification-settings" className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center gap-3 border-b border-gray-200 bg-canvas px-6 py-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
          <Bell className="h-5 w-5 text-primary-700" aria-hidden="true" />
        </span>
        <h2 id="notification-settings" className="text-xl font-semibold text-gray-900">{t('settings.notifications.title')}</h2>
      </div>
      <div className="space-y-2 p-6">
        <Switch
          label={t('notifications.device.label')}
          description={t(`notifications.device.${deviceHint}`)}
          checked={device.state === 'on'}
          disabled={device.busy || (device.state !== 'on' && device.state !== 'off')}
          onChange={device.toggle}
        />
        <Switch
          label={t('settings.notifications.email')}
          description={t(role === 'company' ? 'settings.notifications.emailDescCompany' : 'settings.notifications.emailDesc')}
          checked={preferences?.emailNotifications ?? false}
          disabled={!preferences || status === 'saving'}
          onChange={() => save({ emailNotifications: !preferences?.emailNotifications })}
        />
        {preferences && preferences.topics.length > 0 && (
          <div className="border-t border-line pt-4">
            <h3 className="text-base font-semibold text-ink">{t('notifications.settings.topics')}</h3>
            <p className="mb-2 text-sm text-body">{t('notifications.settings.topicsHint')}</p>
            {preferences.topics.map((topic) => {
              const isOn = !preferences.muted.includes(topic);
              return (
                <Switch
                  key={topic}
                  label={topicLabel(topic)}
                  checked={isOn}
                  disabled={status === 'saving'}
                  onChange={() =>
                    save({ muted: isOn ? [...preferences.muted, topic] : preferences.muted.filter((entry) => entry !== topic) })
                  }
                />
              );
            })}
          </div>
        )}
        <p role="status" className={status === 'failed' || device.failed ? 'text-sm text-danger-600' : 'text-sm text-success-700'}>
          {status === 'failed' || device.failed ? t('common.error') : status === 'saved' ? t('common.success') : ''}
        </p>
      </div>
    </section>
  );
}
