import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import httpClient from '@/shared/api/httpClient';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Alert } from '@/shared/ui/Alert';
import { Input } from '@/shared/ui/Input';
import { AuthShell } from '@/widgets/auth-shell';

type UserType = 'student' | 'company' | 'admin';

const USER_TYPES: UserType[] = ['student', 'company', 'admin'];

function getStatus(err: unknown): number | undefined {
  if (err && typeof err === 'object') {
    return (err as { response?: { status?: number } }).response?.status;
  }
  return undefined;
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const initialType = searchParams.get('type');
  const [selectedType, setSelectedType] = useState<UserType>(
    USER_TYPES.includes(initialType as UserType) ? (initialType as UserType) : 'student'
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const schema = useMemo(
    () => z.object({ email: z.string().trim().email(t('auth.invalidEmail')) }),
    [t]
  );
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    setError(null);
    try {
      await httpClient.post('/api/auth/forgot-password', { email: data.email, type: selectedType });
      setSentTo(data.email);
    } catch (err: unknown) {
      setError(getStatus(err) === 429 ? t('passwordReset.tooManyRequests') : t('passwordReset.failed'));
    } finally {
      setIsLoading(false);
    }
  };

  // The server answers the same way whether or not the account exists, so the
  // confirmation must not claim that an email was actually sent.
  if (sentTo) {
    return (
      <AuthShell title={t('passwordReset.forgot.sentTitle')}>
        <div role="status" className="space-y-4">
          <p className="text-body">{t('passwordReset.forgot.sentBody', { email: sentTo })}</p>
          <p className="text-sm text-muted-foreground">{t('passwordReset.forgot.sentHint')}</p>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <Link to="/login" className="font-medium text-ink underline underline-offset-2 hover:text-primary-700">
            {t('passwordReset.backToSignIn')}
          </Link>
          <button
            type="button"
            onClick={() => {
              reset();
              setSentTo(null);
            }}
            className="font-medium text-muted-foreground underline underline-offset-2 hover:text-ink"
          >
            {t('passwordReset.forgot.tryAgain')}
          </button>
        </div>
      </AuthShell>
    );
  }

  const typeOptions: { type: UserType; label: string }[] = [
    { type: 'student', label: t('auth.student') },
    { type: 'company', label: t('auth.company') },
    { type: 'admin', label: t('auth.admin') },
  ];

  return (
    <AuthShell title={t('passwordReset.forgot.title')} description={t('passwordReset.forgot.subtitle')}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">{t('auth.iAmA')}</legend>
          <div className="grid grid-cols-3 rounded-md border border-neutral-300 p-0.5">
            {typeOptions.map(({ type, label }) => (
              <label
                key={type}
                className={cn(
                  'cursor-pointer rounded px-2 py-1.5 text-center text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                  selectedType === type ? 'bg-ink text-white' : 'text-body hover:bg-canvas hover:text-ink'
                )}
              >
                <input
                  type="radio"
                  name="accountType"
                  value={type}
                  checked={selectedType === type}
                  onChange={() => setSelectedType(type)}
                  className="sr-only"
                />
                {label}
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
          error={errors.email?.message}
          {...register('email')}
        />

        <Button type="submit" size="lg" className="w-full" isLoading={isLoading}>
          {t('passwordReset.forgot.submit')}
        </Button>
      </form>

      <p className="mt-6 text-sm">
        <Link to="/login" className="font-medium text-ink underline underline-offset-2 hover:text-primary-700">
          {t('passwordReset.backToSignIn')}
        </Link>
      </p>
    </AuthShell>
  );
}
