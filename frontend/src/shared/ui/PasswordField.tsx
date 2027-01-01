import type { InputHTMLAttributes, Ref } from 'react';
import { cn } from '@/shared/lib/utils';
import { PasswordInput } from './PasswordInput';

interface PasswordFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** `new-password` unless the field asks for the one in use. */
  autoComplete?: 'new-password' | 'current-password';
  registration: InputHTMLAttributes<HTMLInputElement> & { ref: Ref<HTMLInputElement> };
}

/** Labelled password field, with the rules for a new password underneath. */
export function PasswordField({ id, label, hint, error, autoComplete = 'new-password', registration }: PasswordFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <PasswordInput
        id={id}
        autoComplete={autoComplete}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          'h-10 w-full rounded-md border bg-surface ps-3 text-ink',
          'focus:outline-none focus-visible:outline-none focus-visible:shadow-none focus:border-ink focus:ring-2 focus:ring-gold/40',
          error ? 'border-danger-600' : 'border-neutral-400 hover:border-neutral-500'
        )}
        {...registration}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-danger-600">{error}</p>
      ) : (
        hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
