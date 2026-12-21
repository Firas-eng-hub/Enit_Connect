import { useTranslation } from 'react-i18next';
import { isClosed, needsNewTimes, openInterview, upcomingInterview, type CompanyApplication } from '@/entities/application';
import { formatRelativeDay, formatTime, formatWeekday } from '@/shared/lib/dates';
import { resolvePictureSrc } from '@/shared/lib/media';
import { cn, joinParts } from '@/shared/lib/utils';
import { Avatar } from '@/shared/ui/Avatar';
import { applicantName } from '../model';

interface ApplicantListProps {
  applications: CompanyApplication[];
  now: number;
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function ApplicantList({ applications, now, activeId, onSelect }: ApplicantListProps) {
  const { t } = useTranslation();

  const note = (application: CompanyApplication): { text: string; urgent?: boolean } => {
    if (needsNewTimes(application)) return { text: t('pipeline.row.newTimes'), urgent: true };
    const slot = upcomingInterview(application, now)?.chosenSlot;
    if (slot) return { text: `${formatWeekday(slot)}, ${formatTime(slot)}` };
    if (openInterview(application)?.status === 'proposed') return { text: t('pipeline.row.awaiting') };
    return { text: formatRelativeDay(application.updatedAt, now) };
  };

  return (
    <ul className="overflow-hidden rounded-lg border border-line bg-surface">
      {applications.map((application) => {
        const { applicant, id, status } = application;
        const name = applicantName(applicant, t('pipeline.deletedApplicant'));
        const active = id === activeId;
        const unread = status === 'pending';
        const closed = isClosed(status);
        const { text, urgent } = note(application);
        return (
          <li key={id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active || undefined}
              className={cn(
                'relative flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-canvas focus-visible:z-10',
                active && 'bg-canvas'
              )}
            >
              {active && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-gold" />}
              <span className={cn('shrink-0', closed && 'opacity-60')}>
                <Avatar src={resolvePictureSrc(applicant.picture)} fallback={name} alt="" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate', unread ? 'font-semibold text-ink' : closed ? 'text-body' : 'font-medium text-ink')}>
                  {name}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {joinParts([applicant.class, applicant.promotion]) || applicant.city}
                </span>
              </span>
              <span className="shrink-0 text-end text-sm">
                <span className={cn('block', unread ? 'font-semibold text-ink' : closed ? 'text-muted-foreground' : 'text-ink')}>
                  {t(`pipeline.stages.${status}`)}
                </span>
                <span className={cn('block', urgent ? 'font-medium text-gold-700' : 'text-muted-foreground')}>{text}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
