import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import httpClient from '@/shared/api/httpClient';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { Button } from '@/shared/ui/Button';
import { Alert } from '@/shared/ui/Alert';
import { getApiError, newPasswordField } from '@/features/auth/lib/passwordRules';
import { PasswordField } from '@/features/auth/ui/PasswordField';
import { AuthShell } from '@/widgets/auth-shell';

// Must match Backend/utils/passwordReset.js: 32 random bytes, hex-encoded.
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

// The emailed link carries the token in the URL fragment (#token=...), which
// browsers never send to the server or leak through the Referer header.
function readTokenFromHash(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { checkAuth } = useAuth();
  // Read once: the fragment is scrubbed from the address bar right after.
  const [token] = useState(() => readTokenFromHash(location.hash));
  const [status, setStatus] = useState<'form' | 'done' | 'invalid'>(token ? 'form' : 'invalid');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Keep the token out of browser history and away from anyone glancing at the screen.
  useEffect(() => {
    if (location.hash) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location.hash, location.pathname, location.search, navigate]);

  const schema = useMemo(
    () =>
      z
        .object({
          password: newPasswordField(t),
          confirmPassword: z.string(),
        })
        .refine((data) => data.password === data.confirmPassword, {
          message: t('passwordReset.v.passwordMismatch'),
          path: ['confirmPassword'],
        }),
    [t]
  );
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    setError(null);
    try {
      await httpClient.post('/api/auth/reset-password', { token, password: data.password });
      setStatus('done');
      // The reset ended every session, including one this browser may hold:
      // resync so "Sign in" is not bounced to a dashboard by the visitor guard.
      void checkAuth();
    } catch (err: unknown) {
      const { status: httpStatus, code } = getApiError(err);
      if (code === 'INVALID_RESET_TOKEN') {
        setStatus('invalid');
      } else if (code === 'PASSWORD_REJECTED') {
        // Deliberately vague: the server does not say why (see auth.controller).
        setError(t('passwordReset.reset.rejected'));
      } else if (httpStatus === 429) {
        setError(t('passwordReset.tooManyRequests'));
      } else if (httpStatus === 400) {
        // Server-side password policy rejected what the form let through.
        setError(t('passwordReset.v.passwordRules'));
      } else {
        setError(t('passwordReset.failed'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (status === 'done') {
    return (
      <AuthShell title={t('passwordReset.reset.doneTitle')} description={t('passwordReset.reset.doneBody')}>
        <Link
          to="/login"
          className="inline-flex h-11 w-full items-center justify-center rounded-md border border-ink bg-ink px-5 font-medium text-white hover:bg-primary-800"
        >
          {t('auth.signIn')}
        </Link>
      </AuthShell>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthShell title={t('passwordReset.reset.invalidTitle')} description={t('passwordReset.reset.invalidBody')}>
        <Link
          to="/forgot-password"
          className="inline-flex h-11 w-full items-center justify-center rounded-md border border-ink bg-ink px-5 font-medium text-white hover:bg-primary-800"
        >
          {t('passwordReset.reset.requestNew')}
        </Link>
        <p className="mt-6 text-sm">
          <Link to="/login" className="font-medium text-ink underline underline-offset-2 hover:text-primary-700">
            {t('passwordReset.backToSignIn')}
          </Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t('passwordReset.reset.title')} description={t('passwordReset.reset.subtitle')}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        {error && <Alert variant="danger">{error}</Alert>}

        <PasswordField
          id="reset-password"
          label={t('passwordReset.reset.newPassword')}
          hint={t('passwordReset.reset.passwordHint')}
          error={errors.password?.message}
          registration={register('password')}
        />
        <PasswordField
          id="reset-confirm-password"
          label={t('passwordReset.reset.confirmPassword')}
          error={errors.confirmPassword?.message}
          registration={register('confirmPassword')}
        />

        <Button type="submit" size="lg" className="w-full" isLoading={isLoading}>
          {t('passwordReset.reset.submit')}
        </Button>
      </form>
    </AuthShell>
  );
}
