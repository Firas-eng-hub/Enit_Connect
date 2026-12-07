import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import httpClient from '@/shared/api/httpClient';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { getApiError, newPasswordField } from '@/features/auth/lib/passwordRules';
import { PasswordField } from './PasswordField';

// Matches the other inputs on the Settings pages.
const SETTINGS_INPUT =
  'w-full px-4 py-3 border rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors';
const SETTINGS_LABEL = 'block text-sm font-semibold text-gray-700 mb-2';

/**
 * Account section of the Settings pages: the signed-in email (read-only),
 * a change-password form, and a fallback that emails a reset link.
 */
export function AccountSettings() {
  const { t } = useTranslation();
  const { user, userType } = useAuth();
  const email = user?.email ?? '';

  const [success, setSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [linkState, setLinkState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const schema = useMemo(
    () =>
      z
        .object({
          currentPassword: z.string().min(1, t('auth.passwordRequired')),
          newPassword: newPasswordField(t),
          confirmPassword: z.string(),
        })
        .refine((d) => d.newPassword !== d.currentPassword, {
          message: t('passwordReset.v.passwordReused'),
          path: ['newPassword'],
        })
        .refine((d) => d.newPassword === d.confirmPassword, {
          message: t('passwordReset.v.passwordMismatch'),
          path: ['confirmPassword'],
        }),
    [t]
  );
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setIsSaving(true);
    setSuccess(false);
    setFormError(null);
    try {
      await httpClient.post('/api/auth/change-password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      reset();
      setSuccess(true);
    } catch (err: unknown) {
      const { status, code } = getApiError(err);
      if (code === 'INVALID_CURRENT_PASSWORD') {
        setError('currentPassword', { message: t('passwordReset.change.wrongCurrent') });
      } else if (code === 'PASSWORD_REUSED') {
        setError('newPassword', { message: t('passwordReset.v.passwordReused') });
      } else if (status === 429) {
        setFormError(t('passwordReset.tooManyRequests'));
      } else if (status === 400) {
        setFormError(t('passwordReset.v.passwordRules'));
      } else {
        setFormError(t('passwordReset.failed'));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const sendResetLink = async () => {
    if (!email || !userType) return;
    setLinkState('sending');
    try {
      await httpClient.post('/api/auth/forgot-password', { email, type: userType });
      setLinkState('sent');
    } catch {
      setLinkState('error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="account-email" className={SETTINGS_LABEL}>
          {t('settings.account.email')}
        </label>
        <input
          id="account-email"
          type="email"
          value={email}
          readOnly
          aria-describedby="account-email-hint"
          className={`${SETTINGS_INPUT} border-gray-300 bg-gray-50 text-gray-600`}
        />
        <p id="account-email-hint" className="mt-1.5 text-sm text-muted-foreground">
          {t('profile.emailCannotChange')}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 border-t border-gray-200 pt-6">
        <div>
          <h3 className="font-semibold text-gray-900">{t('settings.account.changePassword')}</h3>
          <p className="mt-1 text-sm text-gray-600">{t('passwordReset.change.subtitle')}</p>
        </div>

        {success && (
          <Alert variant="success" onClose={() => setSuccess(false)}>
            {t('passwordReset.change.success')}
          </Alert>
        )}
        {formError && <Alert variant="danger">{formError}</Alert>}

        <PasswordField
          id="current-password"
          label={t('passwordReset.change.currentPassword')}
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          registration={register('currentPassword')}
          inputClassName={SETTINGS_INPUT}
          labelClassName={SETTINGS_LABEL}
        />
        <PasswordField
          id="new-password"
          label={t('passwordReset.reset.newPassword')}
          hint={t('passwordReset.reset.passwordHint')}
          error={errors.newPassword?.message}
          registration={register('newPassword')}
          inputClassName={SETTINGS_INPUT}
          labelClassName={SETTINGS_LABEL}
        />
        <PasswordField
          id="confirm-new-password"
          label={t('passwordReset.reset.confirmPassword')}
          error={errors.confirmPassword?.message}
          registration={register('confirmPassword')}
          inputClassName={SETTINGS_INPUT}
          labelClassName={SETTINGS_LABEL}
        />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-gray-600" aria-live="polite">
            {linkState === 'sent' ? (
              t('passwordReset.change.linkSent', { email })
            ) : (
              <>
                {t('passwordReset.change.forgotPrompt')}{' '}
                <button
                  type="button"
                  onClick={sendResetLink}
                  disabled={linkState === 'sending' || !email}
                  className="font-medium text-ink underline underline-offset-2 hover:text-primary-700 disabled:opacity-50"
                >
                  {t('passwordReset.change.sendLink')}
                </button>
                {linkState === 'error' && (
                  <span className="ms-2 text-danger-600">{t('passwordReset.failed')}</span>
                )}
              </>
            )}
          </div>
          <Button type="submit" isLoading={isSaving}>
            {t('settings.account.changePassword')}
          </Button>
        </div>
      </form>
    </div>
  );
}
