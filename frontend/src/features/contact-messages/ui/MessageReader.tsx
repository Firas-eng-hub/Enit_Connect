import { useTranslation } from 'react-i18next';
import { Archive, ArchiveRestore, ArrowLeft, MailOpen, Reply, Trash2 } from 'lucide-react';
import { formatDateTime } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { UserText } from '@/shared/ui/UserText';
import type { ContactMessages } from '../useContactMessages';

export function MessageReader({ inbox }: { inbox: ContactMessages }) {
  const { t } = useTranslation();
  const message = inbox.opened;
  if (!message) {
    return <p className="grid h-full place-items-center p-8 text-center text-sm text-muted-foreground">{t('messagesAdmin.choose')}</p>;
  }

  const reply = new URLSearchParams({
    subject: t('messagesAdmin.replySubject'),
    body: t('messagesAdmin.replyBody', { name: message.name, message: message.message }),
  });
  return (
    <article className="flex min-h-full flex-col p-5 sm:p-6">
      <button
        type="button"
        onClick={inbox.close}
        className="mb-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground hover:text-ink lg:hidden"
      >
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
        {t('messagesAdmin.back')}
      </button>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 border-b border-line pb-4">
        <div className="min-w-0">
          <h2 className="text-lg md:text-lg">{message.name}</h2>
          <p className="break-words text-sm text-muted-foreground"><bdi>{message.email}</bdi></p>
        </div>
        {message.date && (
          <time dateTime={message.date} className="text-sm text-muted-foreground">{formatDateTime(message.date)}</time>
        )}
      </header>
      <UserText as="p" className="max-w-prose flex-1 whitespace-pre-wrap break-words py-5 text-ink">{message.message}</UserText>
      <footer className="flex flex-wrap gap-2 border-t border-line pt-4">
        <a
          // Mail programs read "+" as a plus sign, so spaces must be %20.
          href={`mailto:${encodeURIComponent(message.email)}?${reply.toString().replace(/\+/g, '%20')}`}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-white hover:bg-primary-800"
        >
          <Reply className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          {t('messagesAdmin.reply')}
        </a>
        <Button
          variant="secondary"
          leftIcon={message.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          onClick={() => inbox.update([message.id], { archived: !message.archived })}
        >
          {t(message.archived ? 'messagesAdmin.restore' : 'messagesAdmin.archive')}
        </Button>
        <Button
          variant="ghost"
          leftIcon={<MailOpen className="h-4 w-4" />}
          onClick={() => {
            inbox.close();
            void inbox.update([message.id], { read: false });
          }}
        >
          {t('messagesAdmin.markUnread')}
        </Button>
        <Button variant="ghost" className="text-danger-600 sm:ms-auto" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => inbox.remove([message.id])}>
          {t('common.delete')}
        </Button>
      </footer>
    </article>
  );
}
