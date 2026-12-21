import type { InputHTMLAttributes, Ref } from 'react';
import { cn } from '@/shared/lib/utils';
import { PasswordInput } from './PasswordInput';

interface PasswordFieldProps {
  id: string;
  label: string;
  hint: string;
  error?: string;
  registration: InputHTMLAttributes<HTMLInputElement> & { ref: Ref<HTMLInputElement> };
}

/** Labelled field for choosing a new password, with the rules underneath. */
export function PasswordField({ id, label, hint, error, registration }: PasswordFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <PasswordInput
        id={id}
        autoComplete="new-password"
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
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
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
