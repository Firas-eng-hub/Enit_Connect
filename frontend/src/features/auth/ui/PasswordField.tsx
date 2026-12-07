import type { UseFormRegisterReturn } from 'react-hook-form';
import { cn } from '@/shared/lib/utils';
import { PasswordInput } from '@/shared/ui/PasswordInput';

const AUTH_INPUT =
  'h-10 w-full rounded-md border bg-surface ps-3 text-ink focus:outline-none focus-visible:outline-none focus-visible:shadow-none focus:border-ink focus:ring-2 focus:ring-gold/40';

interface PasswordFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  autoComplete?: 'new-password' | 'current-password';
  registration: UseFormRegisterReturn;
  /** Replaces the default (auth page) input look, e.g. to match Settings. */
  inputClassName?: string;
  labelClassName?: string;
}

/** Labelled password input with hint and error wired up for screen readers. */
export function PasswordField({
  id,
  label,
  hint,
  error,
  autoComplete = 'new-password',
  registration,
  inputClassName = AUTH_INPUT,
  labelClassName = 'mb-1.5 block text-sm font-medium text-ink',
}: PasswordFieldProps) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <PasswordInput
        id={id}
        autoComplete={autoComplete}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy || undefined}
        className={cn(
          inputClassName,
          error ? 'border-danger-600' : 'border-neutral-400 hover:border-neutral-500'
        )}
        {...registration}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
