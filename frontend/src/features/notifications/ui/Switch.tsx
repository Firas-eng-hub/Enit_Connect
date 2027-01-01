import { cn } from '@/shared/lib/utils';

interface SwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}

/** A setting with its on/off switch; the whole row is the target. */
export function Switch({ label, description, checked, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className="flex w-full items-center justify-between gap-4 rounded-md py-2 text-start disabled:opacity-60"
    >
      <span className="min-w-0">
        <span className="block font-medium text-ink">{label}</span>
        {description && <span className="block text-sm text-body">{description}</span>}
      </span>
      <span aria-hidden="true" className={cn('flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors', checked ? 'justify-end bg-primary-700' : 'bg-neutral-300')}>
        <span className="h-5 w-5 rounded-full bg-white" />
      </span>
    </button>
  );
}
