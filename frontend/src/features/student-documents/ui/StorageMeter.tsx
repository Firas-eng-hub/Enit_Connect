import { useTranslation } from 'react-i18next';
import type { StudentLibrary } from '@/entities/document';
import { cn, formatFileSize } from '@/shared/lib/utils';

/** How much of the student's space is used. */
export function StorageMeter({ usage, limits }: Pick<StudentLibrary, 'usage' | 'limits'>) {
  const { t } = useTranslation();
  const share = Math.min(1, Math.max(usage.bytes / limits.bytes, usage.files / limits.files));
  const text = t('documents.usage', {
    files: usage.files,
    maxFiles: limits.files,
    size: formatFileSize(usage.bytes),
    maxSize: formatFileSize(limits.bytes),
  });
  return (
    <div>
      <p className="text-sm text-body tabular-nums">{text}</p>
      <div
        role="meter"
        aria-label={t('documents.usageLabel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={text}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200"
      >
        <div className={cn('h-full rounded-full', share >= 0.9 ? 'bg-warning-600' : 'bg-ink')} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
}
