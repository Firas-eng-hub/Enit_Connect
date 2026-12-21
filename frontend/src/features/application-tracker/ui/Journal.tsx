import { useTranslation } from 'react-i18next';
import type { ApplicationEvent } from '@/entities/application';
import { daysBetween, formatShortDay, formatTime, formatWeekday } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { UserText } from '@/shared/ui/UserText';

interface JournalProps {
  events: ApplicationEvent[];
  now: number;
  /** Someone's answer is awaited: say how long it has been quiet. */
  awaitingNews: boolean;
  /** Who reads it; picks the wording. */
  viewer: 'student' | 'company';
  names: { company: string; student: string };
}

/** The wait before an event, drawn to scale: a week looks longer than a day. */
const gapHeight = (days: number) => Math.min(16 + days * 5, 96);

export function Journal({ events, now, awaitingNews, viewer, names }: JournalProps) {
  const { t } = useTranslation();
  const newestFirst = [...events].reverse();
  const quietDays = events.length ? daysBetween(events[events.length - 1].at, now) : 0;

  const sentence = (event: ApplicationEvent) => {
    const key = event.type === 'status' ? `status_${event.status}` : event.type;
    const slot = event.slot ? `${formatWeekday(event.slot)}, ${formatTime(event.slot)}` : '';
    return t(`applications.journal.${viewer}.${key}`, { ...names, slot, context: slot ? 'slot' : undefined });
  };

  return (
    <ol className="relative">
      {awaitingNews && quietDays >= 2 && (
        <li className="relative ps-7">
          <span aria-hidden="true" className="absolute bottom-0 start-[5px] top-1 border-s-2 border-dotted border-neutral-300" />
          <p className="text-sm text-muted-foreground" style={{ paddingBottom: gapHeight(quietDays) - 14 }}>
            {t('applications.journal.quiet', { count: quietDays })}
          </p>
        </li>
      )}
      {newestFirst.map((event, index) => {
        const older = newestFirst[index + 1];
        const wait = older ? daysBetween(older.at, event.at) : 0;
        return (
          <li key={`${event.type}-${event.at}-${index}`} className="relative ps-7">
            {older && <span aria-hidden="true" className="absolute bottom-0 start-[5px] top-2 border-s-2 border-line" />}
            <span
              aria-hidden="true"
              className={cn(
                'absolute start-0 top-1.5 h-3 w-3 rounded-full border-2 bg-surface',
                index === 0 ? 'border-gold' : 'border-neutral-400'
              )}
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p className={cn('min-w-0', index === 0 ? 'font-medium text-ink' : 'text-body')}>{sentence(event)}</p>
              <time dateTime={event.at} className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {formatShortDay(event.at)}, {formatTime(event.at)}
              </time>
            </div>
            {event.message && (
              <UserText as="blockquote" className="mt-2 whitespace-pre-line break-words rounded-md bg-canvas px-3.5 py-2.5 text-sm text-body">
                {event.message}
              </UserText>
            )}
            {older && (
              <p className="flex items-center text-sm text-muted-foreground" style={{ height: gapHeight(wait) }}>
                {wait >= 2 && t('applications.journal.daysLater', { count: wait })}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
