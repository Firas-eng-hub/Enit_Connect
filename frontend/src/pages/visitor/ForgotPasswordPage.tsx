import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import httpClient from '@/shared/api/httpClient';
import { cn, getApiErrorMessage } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { PasswordField } from '@/shared/ui/PasswordField';
import { AuthShell } from '@/widgets/auth-shell';

type UserType = 'student' | 'company' | 'admin';
const USER_TYPES: UserType[] = ['student', 'company', 'admin'];
const RESEND_SECONDS = 60;

const isUserType = (value: string | null): value is UserType => (USER_TYPES as (string | null)[]).includes(value);

/** Counts down to zero, one second at a time. */
function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return { seconds, start: () => setSeconds(RESEND_SECONDS) };
}

/**
 * Two steps: ask for a code, then enter it with a new password. The address and the step live in
 * the URL, so the link in the email opens the second step directly.
 */
export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const typeParam = params.get('type');
  const userType: UserType = isUserType(typeParam) ? typeParam : 'student';
  const email = params.get('email') ?? '';
  const step = params.get('step') === 'code' && email ? 'code' : 'email';
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);
  const resend = useCountdown();

  const { emailSchema, resetSchema } = useMemo(
    () => ({
      emailSchema: z.object({ email: z.string().trim().email(t('auth.invalidEmail')) }),
      resetSchema: z.object({
        code: z.string().trim().regex(/^\d{6}$/, t('passwordReset.codeError')),
        password: z
          .string()
          .min(8, t('registerPage.v.passwordLength'))
          .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/, t('registerPage.v.passwordRules')),
      }),
    }),
    [t]
  );
  const emailForm = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema), defaultValues: { email } });
  const resetForm = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });

  const requestCode = async (address: string) => {
    setError(null);
    setNotice(null);
    try {
      await httpClient.post('/api/auth/password/forgot', { email: address, userType });
      resend.start();
      return true;
    } catch (err) {
      setError(getApiErrorMessage(err, t('passwordReset.requestFailed')));
      return false;
    }
  };

  const onRequest = emailForm.handleSubmit(async (data) => {
    if (await requestCode(data.email)) setParams({ type: userType, email: data.email, step: 'code' });
  });

  const onResend = async () => {
    if (await requestCode(email)) setNotice(t('passwordReset.resent'));
  };

  const onReset = resetForm.handleSubmit(async (data) => {
    setError(null);
    setNotice(null);
    try {
      await httpClient.post('/api/auth/password/reset', { ...data, email, userType });
      setIsDone(true);
    } catch (err) {
      const invalid = (err as { response?: { data?: { code?: string } } })?.response?.data?.code === 'invalid_code';
      if (invalid) resetForm.setError('code', { message: t('passwordReset.invalidCode') }, { shouldFocus: true });
      else setError(getApiErrorMessage(err, t('passwordReset.resetFailed')));
    }
  });

  const loginPath = userType === 'admin' ? '/admin/login' : '/login';

  if (isDone) {
    return (
      <AuthShell title={t('passwordReset.doneTitle')} description={t('passwordReset.doneBody')}>
        <Link
          to={loginPath}
          className="inline-flex h-11 w-full items-center justify-center rounded-md border border-ink bg-ink px-5 font-medium text-white hover:bg-primary-800"
        >
          {t('auth.signIn')}
        </Link>
      </AuthShell>
    );
  }

  if (step === 'code') {
    return (
      <AuthShell
        title={t('passwordReset.codeTitle')}
        description={
          <>
            {t('passwordReset.codeBody')} <bdi className="font-medium text-ink">{email}</bdi>
          </>
        }
      >
        {/* The keys keep the two steps' fields apart: without them the address would stay in the code field. */}
        <form key="code" onSubmit={onReset} noValidate className="space-y-5">
          {error && <Alert variant="danger">{error}</Alert>}
          {notice && <Alert variant="success">{notice}</Alert>}
          <Input
            id="reset-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            label={t('passwordReset.code')}
            className="tabular-nums tracking-[0.3em]"
            dir="ltr"
            error={resetForm.formState.errors.code?.message}
            {...resetForm.register('code')}
          />
          <PasswordField
            id="reset-password"
            label={t('passwordReset.newPassword')}
            hint={t('registerPage.passwordHint')}
            error={resetForm.formState.errors.password?.message}
            registration={resetForm.register('password')}
          />
          <Button type="submit" size="lg" className="w-full" isLoading={resetForm.formState.isSubmitting}>
            {t('passwordReset.save')}
          </Button>
        </form>
        <div className="mt-8 border-t border-line pt-6">
          <h2 className="text-base md:text-base">{t('passwordReset.noCode')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('passwordReset.noCodeBody')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onResend} disabled={resend.seconds > 0}>
              {resend.seconds > 0 ? t('passwordReset.resendIn', { seconds: resend.seconds }) : t('passwordReset.resend')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setNotice(null);
                setParams({ type: userType });
              }}
            >
              {t('passwordReset.otherAddress')}
            </Button>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('passwordReset.title')} description={t('passwordReset.body')}>
      <form key="email" onSubmit={onRequest} noValidate className="space-y-5">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">{t('auth.iAmA')}</legend>
          <div className="grid grid-cols-3 rounded-md border border-neutral-300 p-0.5">
            {USER_TYPES.map((type) => (
              <label
                key={type}
                className={cn(
                  'cursor-pointer rounded px-2 py-1.5 text-center text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                  userType === type ? 'bg-ink text-white' : 'text-body hover:bg-canvas hover:text-ink'
                )}
              >
                <input
                  type="radio"
                  name="resetType"
                  value={type}
                  checked={userType === type}
                  onChange={() => setParams({ type }, { replace: true })}
                  className="sr-only"
                />
                {t(`auth.${type}`)}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <Alert variant="danger">{error}</Alert>}
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          label={t('auth.emailAddress')}
          error={emailForm.formState.errors.email?.message}
          {...emailForm.register('email')}
        />
        <Button type="submit" size="lg" className="w-full" isLoading={emailForm.formState.isSubmitting}>
          {t('passwordReset.send')}
        </Button>
      </form>
      <p className="mt-6 text-sm">
        <Link to={loginPath} className="font-medium text-ink underline underline-offset-2 hover:text-primary-700">
          {t('passwordReset.backToSignIn')}
        </Link>
      </p>
    </AuthShell>
  );
}
