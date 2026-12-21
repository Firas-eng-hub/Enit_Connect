import { useTranslation } from 'react-i18next';
import type { Mentorship } from '@/entities/mentoring';
import { formatShortDay } from '@/shared/lib/dates';
import { resolvePictureSrc } from '@/shared/lib/media';
import { cn } from '@/shared/lib/utils';
import { Avatar } from '@/shared/ui/Avatar';
import { fullName } from '../lib';

interface ConversationListProps {
  mentorships: Mentorship[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function ConversationList({ mentorships, activeId, onSelect }: ConversationListProps) {
  const { t } = useTranslation();
  const isOpen = ({ status }: Mentorship) => status === 'pending' || status === 'active';

  return (
    <ul className="overflow-hidden rounded-lg border border-line bg-surface">
      {mentorships.map((mentorship) => {
        const { id, other, role, status, unread, lastMessage } = mentorship;
        const active = id === activeId;
        const name = fullName(other);
        const toAnswer = role === 'mentor' && status === 'pending';
        return (
          <li key={id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active || undefined}
              className={cn(
                'relative flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-canvas focus-visible:z-10',
                active && 'bg-canvas'
              )}
            >
              {active && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-gold" />}
              <span className={cn('shrink-0', !isOpen(mentorship) && 'opacity-60')}>
                <Avatar src={resolvePictureSrc(other.picture)} fallback={name} alt="" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={cn('truncate', unread ? 'font-semibold text-ink' : 'font-medium text-ink')}>{name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {formatShortDay(lastMessage?.at ?? mentorship.createdAt)}
                  </span>
                </span>
                <span className={cn('block truncate text-sm', unread ? 'font-medium text-ink' : 'text-muted-foreground')}>
                  {lastMessage?.mine ? t('mentoring.you', { text: lastMessage.body }) : lastMessage?.body}
                </span>
                {status !== 'active' && (
                  <span className={cn('mt-0.5 block text-sm', toAnswer ? 'font-medium text-gold-700' : 'text-muted-foreground')}>
                    {t(toAnswer ? 'mentoring.status.toAnswer' : `mentoring.status.${status}`)}
                  </span>
                )}
              </span>
              {!!unread && (
                <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1.5 text-xs font-semibold tabular-nums text-white">
                  {unread}
                  <span className="sr-only"> {t('mentoring.unread')}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
