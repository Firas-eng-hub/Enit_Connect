import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { NotificationSettings, type NotificationRole } from '@/features/notifications';
import { LanguageSwitcher } from '@/shared/ui/LanguageSwitcher';
import { PageHeader } from '@/shared/ui/PageHeader';
import { SettingsSection } from '@/shared/ui/SettingsSection';
import { PasswordCard } from './PasswordCard';

/** The settings page of every account type. */
export function SettingsView({ role }: { role: NotificationRole }) {
  const { t } = useTranslation();
  return (
    <div className="max-w-3xl">
      <PageHeader title={t('settings.title')} description={t(role === 'company' ? 'settings.companySubtitle' : 'settings.subtitle')} />
      <div className="space-y-6">
        <NotificationSettings role={role} />
        <PasswordCard role={role} />
        <SettingsSection icon={Globe} title={t('settings.language.title')}>
          <LanguageSwitcher variant="settings" />
        </SettingsSection>
      </div>
    </div>
  );
}
