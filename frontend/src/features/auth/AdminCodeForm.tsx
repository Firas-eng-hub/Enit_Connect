import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { useAuth } from './hooks/useAuth';
import { loginErrorText } from './loginErrors';

interface AdminCodeFormProps {
  challenge: string;
  onDone: () => void;
  onBack: () => void;
}

/** Second step of the admin sign-in: the code sent by email. */
export function AdminCodeForm({ challenge, onDone, onBack }: AdminCodeFormProps) {
  const { t } = useTranslation();
  const { verifyAdminCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError(t('verifyPage.codeError'));
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await verifyAdminCode(challenge, code);
      onDone();
    } catch (err) {
      setError(loginErrorText(err, t));
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error && <Alert variant="danger">{error}</Alert>}
      <Input
        id="admin-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        label={t('auth.adminCode')}
        className="tracking-[0.3em] tabular-nums"
        dir="ltr"
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
      />
      <Button type="submit" size="lg" className="w-full" isLoading={isLoading}>
        {t('auth.signIn')}
      </Button>
      <Button type="button" variant="secondary" className="w-full" onClick={onBack}>
        {t('auth.adminCodeBack')}
      </Button>
    </form>
  );
}
