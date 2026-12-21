import { useTranslation } from 'react-i18next';
import { MapPin, Phone, Video } from 'lucide-react';
import type { Interview } from '@/entities/application';
import { cn } from '@/shared/lib/utils';
import { UserText } from '@/shared/ui/UserText';

const ICONS = { video: Video, onsite: MapPin, phone: Phone };

const isWebLink = (value: string | null): value is string => !!value && /^https?:\/\//i.test(value);

/** How and where an interview takes place, and what the company wrote about it. */
export function InterviewFacts({
  interview,
  company,
  linkable = false,
  viewer = 'student',
  className,
}: {
  interview: Interview;
  company: string;
  /** Offer the call link. Off while the time is still open. */
  linkable?: boolean;
  viewer?: 'student' | 'company';
  className?: string;
}) {
  const { t } = useTranslation();
  const Icon = ICONS[interview.mode];
  const where = interview.location;
  return (
    <div className={cn('space-y-3 text-sm', className)}>
      <p className="flex items-start gap-2 text-body">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 break-words">
          {t(`applications.modes.${interview.mode}`)}, {t('applications.minutes', { count: interview.durationMinutes })}
          {where && !isWebLink(where) && <UserText className="block text-ink">{where}</UserText>}
          {linkable && isWebLink(where) && (
            <a href={where} target="_blank" rel="noopener noreferrer" className="block break-all font-medium text-ink underline underline-offset-2 hover:text-primary-700">
              {where}
            </a>
          )}
          {interview.mode === 'video' && !where && <span className="block">{t(viewer === 'student' ? 'applications.linkLater' : 'pipeline.interview.linkMissing', { company })}</span>}
        </span>
      </p>
      {interview.note && (
        <blockquote className="border-s-2 border-line ps-3 text-body">
          <UserText className="block whitespace-pre-line">{interview.note}</UserText>
        </blockquote>
      )}
    </div>
  );
}
