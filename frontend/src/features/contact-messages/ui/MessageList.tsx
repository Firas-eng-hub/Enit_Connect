import { useTranslation } from 'react-i18next';
import { cn, displayLocale, formatDate } from '@/shared/lib/utils';
import { Checkbox } from '@/shared/ui/Checkbox';
import { UserText } from '@/shared/ui/UserText';
import type { ContactMessage, ContactMessages } from '../useContactMessages';

/** The hour for today, the day for anything older. */
const shortDate = (value: string) => {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(displayLocale(), { hour: '2-digit', minute: '2-digit' })
    : formatDate(date);
};

function Row({ message, inbox }: { message: ContactMessage; inbox: ContactMessages }) {
  const { t } = useTranslation();
  const isOpen = inbox.opened?.id === message.id;
  return (
    <li className={cn('flex gap-3 border-b border-s-2 border-b-line ps-4', isOpen ? 'border-s-gold bg-canvas' : 'border-s-transparent hover:bg-canvas')}>
      <div className="pt-3">
        <Checkbox
          id={`message-${message.id}`}
          aria-label={t('messagesAdmin.select', { name: message.name })}
          checked={inbox.checked.has(message.id)}
          onChange={() => inbox.toggle(message.id)}
        />
      </div>
      <button
        type="button"
        onClick={() => inbox.open(message)}
        aria-current={isOpen ? 'true' : undefined}
        className="min-w-0 flex-1 py-3 pe-4 text-start"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className={cn('flex min-w-0 items-center gap-2', message.read ? 'text-body' : 'font-semibold text-ink')}>
            <span className="truncate">{message.name}</span>
            {!message.read && (
              <>
                <span className="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true" />
                <span className="sr-only">{t('messagesAdmin.unread')}</span>
              </>
            )}
          </span>
          {message.date && (
            <time dateTime={message.date} className="shrink-0 text-xs text-muted-foreground">
              {shortDate(message.date)}
            </time>
          )}
        </span>
        <UserText className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{message.message}</UserText>
      </button>
    </li>
  );
}

export function MessageList({ inbox }: { inbox: ContactMessages }) {
  const { t } = useTranslation();
  if (inbox.visible.length === 0) {
    const reason = inbox.search.trim() ? 'noMatch' : inbox.view === 'inbox' ? 'inboxEmpty' : `${inbox.view}Empty`;
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t(`messagesAdmin.${reason}`)}</p>;
  }
  return (
    <ul>
      {inbox.visible.map((message) => (
        <Row key={message.id} message={message} inbox={inbox} />
      ))}
    </ul>
  );
}
