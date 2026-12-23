import type { ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

interface ToolButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  /** Shown as a bar under the icon, for the colour tools. */
  bar?: string;
}

export function ToolButton({ icon: Icon, label, active, bar, className, ...props }: ToolButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      // Keeps the text selection, and on phones the keyboard, while a tool is used.
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        'relative inline-flex h-8 w-8 items-center justify-center rounded-md text-body hover:bg-neutral-100 hover:text-ink',
        'disabled:pointer-events-none disabled:opacity-40',
        active && 'bg-primary-100 text-ink hover:bg-primary-100',
        className
      )}
      {...props}
    >
      <Icon className={cn('h-4 w-4', bar !== undefined && '-mt-1.5')} aria-hidden="true" />
      {bar !== undefined && (
        <span className="absolute inset-x-1.5 bottom-1 h-1 rounded-sm border border-black/10" style={{ backgroundColor: bar }} />
      )}
    </button>
  );
}
