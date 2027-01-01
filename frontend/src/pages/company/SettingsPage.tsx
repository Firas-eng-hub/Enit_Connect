import { Building2, Lock, Globe } from 'lucide-react';
import { PasswordInput } from '@/shared/ui/PasswordInput';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotificationSettings } from '@/features/notifications';
import { LanguageSwitcher } from '@/shared/ui/LanguageSwitcher';

export function SettingsPage() {
  const { t } = useTranslation();

  const [profileVisibility, setProfileVisibility] = useState('public');

  return (
    <div>
      <div className="mb-8 pb-5 border-b border-line">
        <h1 className="text-2xl font-semibold text-ink mb-2">{t('settings.title')}</h1>
        <p className="text-muted-foreground text-lg">{t('settings.companySubtitle')}</p>
      </div>

      <div className="space-y-6">
        {/* Company account */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="bg-canvas px-6 py-4 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <div className="bg-primary-50 w-10 h-10 rounded-xl flex items-center justify-center text-primary-700">
                <Building2 className="w-5 h-5 text-primary-700" />
              </div>
              <h2 className="text-xl font-semibold text-gray-900">{t('settings.account.title')}</h2>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">{t('settings.account.email')}</label>
              <input type="email" defaultValue="contact@company.com" className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">{t('settings.account.changePassword')}</label>
              <PasswordInput autoComplete="new-password" placeholder={t('settings.account.passwordPlaceholder')} className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors" />
            </div>
          </div>
        </div>

        <NotificationSettings role="company" />

        {/* Privacy */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="bg-canvas px-6 py-4 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <div className="bg-primary-50 w-10 h-10 rounded-xl flex items-center justify-center text-primary-700">
                <Lock className="w-5 h-5 text-primary-700" />
              </div>
              <h2 className="text-xl font-semibold text-gray-900">{t('settings.privacy.title')}</h2>
            </div>
          </div>
          <div className="p-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('settings.privacy.visibilityCompany')}</label>
            <select value={profileVisibility} onChange={(e) => setProfileVisibility(e.target.value)} className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors bg-white">
              <option value="public">{t('settings.privacy.publicCompany')}</option>
              <option value="verified">{t('settings.privacy.verifiedCompany')}</option>
              <option value="private">{t('settings.privacy.privateCompany')}</option>
            </select>
          </div>
        </div>

        {/* Language */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="bg-canvas px-6 py-4 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <div className="bg-primary-50 w-10 h-10 rounded-xl flex items-center justify-center text-primary-700">
                <Globe className="w-5 h-5 text-primary-700" />
              </div>
              <h2 className="text-xl font-semibold text-gray-900">{t('settings.language.title')}</h2>
            </div>
          </div>
          <div className="p-6">
            <LanguageSwitcher variant="settings" />
          </div>
        </div>

        <div className="flex justify-end">
          <span className="px-6 py-3 text-sm font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            {t('settings.notifications.autoSave')}
          </span>
        </div>
      </div>
    </div>
  );
}
