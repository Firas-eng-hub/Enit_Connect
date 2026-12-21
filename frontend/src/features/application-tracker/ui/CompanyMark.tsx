import { useState } from 'react';
import { resolvePictureSrc } from '@/shared/lib/media';
import { cn, getInitials } from '@/shared/lib/utils';

/** Company logo, or its initials when there is none or it can't be loaded. */
export function CompanyMark({ name, logo, className }: { name: string; logo?: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : resolvePictureSrc(logo);
  const frame = cn('h-10 w-10 shrink-0 rounded-md border border-line', className);
  if (src) return <img src={src} alt="" onError={() => setFailed(true)} className={cn(frame, 'bg-surface object-contain')} />;
  return (
    <span aria-hidden="true" className={cn(frame, 'flex items-center justify-center bg-primary-50 text-sm font-semibold text-primary-800')}>
      {getInitials(name.trim()) || '?'}
    </span>
  );
}
