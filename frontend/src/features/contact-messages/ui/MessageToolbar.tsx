import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { VIEWS, type ContactMessages } from '../useContactMessages';

/** What can be done with the checked messages. Only there while something is checked. */
function SelectionBar({ inbox }: { inbox: ContactMessages }) {
  const { t } = useTranslation();
  const ids = [...inbox.checked];
  const chosen = inbox.messages.filter((message) => inbox.checked.has(message.id));
  const someUnread = chosen.some((message) => !message.read);
  const archived = inbox.view === 'archived';
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-2 border-b border-line bg-canvas px-4 py-2">
      <p role="status" className="me-2 text-sm font-medium text-ink">{t('messagesAdmin.selected', { count: ids.length })}</p>
      {ids.length < inbox.visible.length && (
        <Button variant="ghost" size="sm" onClick={inbox.checkAll}>{t('messagesAdmin.selectAll')}</Button>
      )}
      <Button variant="secondary" size="sm" onClick={() => inbox.update(ids, { read: someUnread })}>
        {t(someUnread ? 'messagesAdmin.markRead' : 'messagesAdmin.markUnread')}
      </Button>
      <Button variant="secondary" size="sm" onClick={() => inbox.update(ids, { archived: !archived })}>
        {t(archived ? 'messagesAdmin.restore' : 'messagesAdmin.archive')}
      </Button>
      <Button variant="secondary" size="sm" className="text-danger-600" onClick={() => inbox.remove(ids)}>
        {t('common.delete')}
      </Button>
      <Button variant="ghost" size="sm" className="ms-auto px-2" onClick={inbox.uncheckAll} aria-label={t('messagesAdmin.clearSelection')}>
        <X className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

export function MessageToolbar({ inbox }: { inbox: ContactMessages }) {
  const { t } = useTranslation();
  if (inbox.checked.size > 0) return <SelectionBar inbox={inbox} />;
  return (
    <div className="flex flex-col gap-3 border-b border-line px-4 pt-3 sm:min-h-14 sm:flex-row sm:items-center sm:justify-between sm:py-2">
      <div role="group" aria-label={t('messagesAdmin.show')} className="order-2 flex gap-1 sm:order-1">
        {VIEWS.map((view) => (
          <button
            key={view}
            type="button"
            aria-pressed={inbox.view === view}
            onClick={() => inbox.show(view)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium max-sm:mb-2',
              inbox.view === view ? 'bg-primary-50 text-ink' : 'text-muted-foreground hover:text-ink'
            )}
          >
            {t(`messagesAdmin.${view}`)}
            {view === 'unread' && inbox.unread > 0 && <span className="tabular-nums">{inbox.unread}</span>}
          </button>
        ))}
      </div>
      <div className="order-1 w-full sm:order-2 sm:max-w-xs">
        <Input
          id="message-search"
          type="search"
          aria-label={t('messagesAdmin.search')}
          placeholder={t('messagesAdmin.search')}
          value={inbox.search}
          onChange={(event) => inbox.setSearch(event.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />
      </div>
    </div>
  );
}
