import { cloneElement, isValidElement, useState, useRef, useEffect, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

export interface DropdownProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export function Dropdown({ trigger, children, align = 'right', className }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const menuItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []);

  // Move focus into the menu when it opens, so arrow keys work right away.
  useEffect(() => {
    if (isOpen) menuItems()[0]?.focus();
  }, [isOpen]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = menuItems();
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (event.key === 'Tab') {
      setIsOpen(false);
    }
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        dropdownRef.current?.querySelector<HTMLElement>('button, [tabindex]')?.focus();
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen]);

  return (
    <div ref={dropdownRef} className={cn('relative inline-block', className)}>
      {/* The trigger is expected to be a <button>, which handles keyboard activation itself. */}
      <div onClick={() => setIsOpen(!isOpen)} className="cursor-pointer">
        {isValidElement(trigger)
          ? cloneElement(trigger as ReactElement<Record<string, unknown>>, {
              'aria-haspopup': 'menu',
              'aria-expanded': isOpen,
            })
          : trigger}
      </div>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div
            ref={menuRef}
            role="menu"
            onKeyDown={handleMenuKeyDown}
            className={cn(
              'absolute z-50 mt-2 min-w-[200px] bg-surface rounded-lg border border-line',
              'shadow-overlay animate-fade-in overflow-hidden',
              align === 'right' ? 'end-0' : 'start-0'
            )}
          >
            <div className="p-1" onClick={() => setIsOpen(false)}>
              {children}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export interface DropdownItemProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
  icon?: ReactNode;
  className?: string;
}

export function DropdownItem({ children, onClick, disabled, danger, icon, className }: DropdownItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'w-full flex items-center gap-2 px-3 py-2 text-sm text-start rounded-md',
        'appearance-none border-0 bg-transparent',
        'hover:bg-neutral-100 focus-visible:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed',
        danger && 'text-danger-600 hover:bg-danger-50',
        className
      )}
    >
      {icon && <span className="w-4 h-4 flex-shrink-0" aria-hidden="true">{icon}</span>}
      {children}
    </button>
  );
}

export function DropdownDivider() {
  return <div role="separator" className="my-1 border-t border-border" />;
}

export interface DropdownButtonProps {
  children: ReactNode;
  className?: string;
}

export function DropdownButton({ children, className }: DropdownButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium',
        'bg-surface border border-neutral-300 rounded-md',
        'hover:bg-neutral-50 transition-colors',
        className
      )}
    >
      {children}
      <ChevronDown className="w-4 h-4" aria-hidden="true" />
    </button>
  );
}
