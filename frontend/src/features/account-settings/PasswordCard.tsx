import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { z } from 'zod';
import { syncDevicePush, type NotificationRole } from '@/features/notifications';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { PasswordField } from '@/shared/ui/PasswordField';
import { SettingsSection } from '@/shared/ui/SettingsSection';
import { useToastHelpers } from '@/shared/ui/Toast';

const errorCode = (err: unknown) => (err as { response?: { data?: { code?: string } } })?.response?.data?.code;

/** Changes the password of the signed-in account. This device stays signed in, the others don't. */
export function PasswordCard({ role }: { role: NotificationRole }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const schema = useMemo(
    () =>
      z.object({
        current: z.string().min(1, t('settings.password.currentMissing')),
        next: z
          .string()
          .min(8, t('registerPage.v.passwordLength'))
          .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/, t('registerPage.v.passwordRules')),
      }),
    [t]
  );
  const { register, handleSubmit, reset, setError, formState } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { current: '', next: '' },
  });
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async ({ current, next }) => {
    try {
      await httpClient.post('/api/auth/password/change', { current_password: current, password: next });
      reset();
      toast.success(t('settings.password.changed'));
      // The change also stopped notifications on every device; this one goes on.
      syncDevicePush(role).catch(() => undefined);
    } catch (err) {
      const code = errorCode(err);
      if (code === 'wrong_password') setError('current', { message: t('settings.password.wrong') }, { shouldFocus: true });
      else if (code === 'same_password') setError('next', { message: t('settings.password.same') }, { shouldFocus: true });
      else setError('root', { message: getApiErrorMessage(err, t('settings.password.failed')) });
    }
  });

  return (
    <SettingsSection icon={KeyRound} title={t('settings.password.title')}>
      <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
        <p className="text-sm text-body">{t('settings.password.intro')}</p>
        {errors.root && <Alert variant="danger">{errors.root.message}</Alert>}
        <PasswordField
          id="current-password"
          autoComplete="current-password"
          label={t('settings.password.current')}
          error={errors.current?.message}
          registration={register('current')}
        />
        <PasswordField
          id="new-password"
          label={t('settings.password.new')}
          hint={t('registerPage.passwordHint')}
          error={errors.next?.message}
          registration={register('next')}
        />
        <Button type="submit" isLoading={isSubmitting}>{t('settings.password.save')}</Button>
      </form>
    </SettingsSection>
  );
}
