import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import httpClient from '@/shared/api/httpClient';
import { SettingsSection } from '@/shared/ui/SettingsSection';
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
    <SettingsSection icon={Bell} title={t('settings.notifications.title')}>
      <div className="space-y-2">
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
    </SettingsSection>
  );
}
