import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** One titled card of a settings page. */
export function SettingsSection({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-lg border border-line bg-surface">
      <h2 id={id} className="flex items-center gap-2.5 border-b border-line px-6 py-4 text-lg md:text-lg">
        <Icon className="h-5 w-5 text-primary-700" aria-hidden="true" />
        {title}
      </h2>
      <div className="p-6">{children}</div>
    </section>
  );
}
