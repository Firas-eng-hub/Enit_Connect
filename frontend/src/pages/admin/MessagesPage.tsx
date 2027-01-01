import { useTranslation } from 'react-i18next';
import { CheckCheck, Inbox, RefreshCw } from 'lucide-react';
import { MessageList, MessageReader, MessageToolbar, useContactMessages } from '@/features/contact-messages';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

/** Messages from the public contact form: a list beside the open message, one of the two on a phone. */
export function MessagesPage() {
  const { t } = useTranslation();
  const inbox = useContactMessages();

  return (
    <div>
      <PageHeader
        title={t('messagesAdmin.title')}
        description={t('messagesAdmin.subtitle')}
        actions={
          <>
            {inbox.unread > 0 && (
              <Button variant="secondary" leftIcon={<CheckCheck className="h-4 w-4" />} onClick={inbox.markAllRead}>
                {t('messagesAdmin.markAllRead')}
              </Button>
            )}
            <Button variant="secondary" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={inbox.load}>
              {t('common.refresh')}
            </Button>
          </>
        }
      />
      <PageState
        loading={inbox.status === 'loading'}
        error={inbox.status === 'failed' ? t('messagesAdmin.loadFailed') : null}
        onRetry={inbox.load}
        isEmpty={inbox.messages.length === 0}
        empty={
          <EmptyState
            className="rounded-lg border border-line bg-surface py-20"
            icon={<Inbox className="h-8 w-8" />}
            title={t('messagesAdmin.emptyTitle')}
            description={t('messagesAdmin.emptyBody')}
          />
        }
      >
        <section aria-label={t('messagesAdmin.title')} className="overflow-hidden rounded-lg border border-line bg-surface">
          <div className={cn(inbox.opened && 'max-lg:hidden')}>
            <MessageToolbar inbox={inbox} />
          </div>
          <div className="lg:grid lg:h-[max(480px,calc(100vh-300px))] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className={cn('lg:overflow-y-auto lg:border-e lg:border-line', inbox.opened && 'max-lg:hidden')}>
              <MessageList inbox={inbox} />
            </div>
            <div className={cn('lg:overflow-y-auto', !inbox.opened && 'max-lg:hidden')}>
              <MessageReader key={inbox.opened?.id} inbox={inbox} />
            </div>
          </div>
        </section>
      </PageState>
    </div>
  );
}
