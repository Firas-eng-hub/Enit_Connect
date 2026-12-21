import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { mentoringApi, useThread, useThreadChange, type MentorshipThread } from '@/entities/mentoring';
import { daysBetween, formatLongDay, formatTime } from '@/shared/lib/dates';
import { resolvePictureSrc } from '@/shared/lib/media';
import { cn } from '@/shared/lib/utils';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { PageState } from '@/shared/ui/PageState';
import { Skeleton } from '@/shared/ui/Skeleton';
import { Textarea } from '@/shared/ui/Textarea';
import { useToastHelpers } from '@/shared/ui/Toast';
import { describePerson, fullName, mentoringError } from '../lib';
import { UserText } from '@/shared/ui/UserText';

function Messages({ thread }: { thread: MentorshipThread }) {
  const endRef = useRef<HTMLDivElement>(null);
  const count = thread.messages.length;
  useEffect(() => {
    const box = endRef.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [count]);

  return (
    <div className="max-h-[28rem] min-h-40 space-y-3 overflow-y-auto px-5 py-5 sm:px-6" tabIndex={0} role="log">
      {thread.messages.map((message, index) => {
        const previous = thread.messages[index - 1];
        const newDay = !previous || daysBetween(previous.at, message.at) !== 0;
        return (
          <div key={message.id}>
            {newDay && <p className="mb-3 mt-1 text-center text-sm text-muted-foreground">{formatLongDay(message.at)}</p>}
            <div className={cn('flex', message.mine && 'justify-end')}>
              <div className={cn('max-w-[85%] rounded-lg px-3.5 py-2.5 sm:max-w-[70%]', message.mine ? 'bg-ink text-white' : 'bg-canvas text-ink')}>
                <UserText as="p" className="whitespace-pre-line break-words">{message.body}</UserText>
                <p className={cn('mt-1 text-xs tabular-nums', message.mine ? 'text-white/70' : 'text-muted-foreground')}>
                  {formatTime(message.at)}
                </p>
              </div>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}

function Composer({ thread }: { thread: MentorshipThread }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [body, setBody] = useState('');
  const send = useThreadChange((text: string) => mentoringApi.sendMessage(thread.id, text));
  const submit = () => {
    const text = body.trim();
    if (!text || send.isPending) return;
    send.mutate(text, { onSuccess: () => setBody(''), onError: (err) => toast.error(mentoringError(err, t)) });
  };
  return (
    <form
      className="flex items-end gap-2 border-t border-line p-4 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Textarea
        id="thread-message"
        aria-label={t('mentoring.writeTo', { name: thread.other.firstname })}
        placeholder={t('mentoring.writeTo', { name: thread.other.firstname })}
        rows={2}
        maxLength={4000}
        className="resize-none"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submit();
        }}
      />
      <Button type="submit" disabled={!body.trim()} isLoading={send.isPending}>{t('mentoring.send')}</Button>
    </form>
  );
}

function Answer({ thread }: { thread: MentorshipThread }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [message, setMessage] = useState('');
  const respond = useThreadChange((accept: boolean) => mentoringApi.respond(thread.id, accept, message.trim() || undefined));
  const answer = (accept: boolean) =>
    respond.mutate(accept, {
      onSuccess: () => toast.success(t(accept ? 'mentoring.accepted' : 'mentoring.declined', { name: thread.other.firstname })),
      onError: (err) => toast.error(mentoringError(err, t)),
    });
  return (
    <div className="space-y-4 border-t border-line p-5 sm:px-6">
      <Textarea
        id="answer-message"
        label={t('mentoring.answerLabel', { name: thread.other.firstname })}
        placeholder={t('mentoring.answerPlaceholder')}
        rows={3}
        maxLength={2000}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => answer(true)} isLoading={respond.isPending && respond.variables === true} disabled={respond.isPending}>
          {t('mentoring.accept')}
        </Button>
        <Button variant="secondary" onClick={() => answer(false)} isLoading={respond.isPending && respond.variables === false} disabled={respond.isPending}>
          {t('mentoring.decline')}
        </Button>
      </div>
    </div>
  );
}

export function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const { data: thread, isPending, isError, refetch } = useThread(id);
  const close = useThreadChange(() => mentoringApi.close(id));

  const onClose = async (kind: 'cancel' | 'end') => {
    const sure = await confirm({
      title: t(`mentoring.${kind}.title`),
      description: t(`mentoring.${kind}.body`, { name: thread?.other.firstname }),
      confirmLabel: t(`mentoring.${kind}.action`),
      cancelLabel: t(`mentoring.${kind}.keep`),
    });
    if (sure) close.mutate(undefined, { onError: (err) => toast.error(mentoringError(err, t)) });
  };

  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="px-5 pt-4 lg:hidden">
        <Button variant="ghost" size="sm" className="-ms-3" onClick={onBack} leftIcon={<ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />}>
          {t('mentoring.backToList')}
        </Button>
      </div>
      <PageState
        loading={isPending}
        error={isError ? t('mentoring.threadFailed') : null}
        onRetry={refetch}
        skeleton={<div className="space-y-3 p-6"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-40 w-full" /></div>}
      >
        {thread && (
          <>
            <header className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-line p-5 sm:items-center sm:px-6">
              <Avatar src={resolvePictureSrc(thread.other.picture)} fallback={fullName(thread.other)} alt="" size="lg" />
              <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-0">
                <h2 className="text-lg md:text-lg">{fullName(thread.other)}</h2>
                <p className="text-sm text-muted-foreground">{describePerson(thread.other, t)}</p>
                <p className="mt-0.5 text-sm text-body">
                  {t(`mentoring.about.${thread.role}`, { topic: t(`mentoring.topics.${thread.topic}`) })}
                </p>
              </div>
              {thread.status === 'active' && (
                <Button variant="ghost" size="sm" className="ms-[3.25rem] sm:ms-0" onClick={() => onClose('end')} isLoading={close.isPending}>
                  {t('mentoring.end.action')}
                </Button>
              )}
              {thread.status === 'pending' && thread.role === 'mentee' && (
                <Button variant="ghost" size="sm" className="ms-[3.25rem] sm:ms-0" onClick={() => onClose('cancel')} isLoading={close.isPending}>
                  {t('mentoring.cancel.action')}
                </Button>
              )}
            </header>
            <Messages thread={thread} />
            {thread.status === 'active' ? (
              <Composer thread={thread} />
            ) : thread.status === 'pending' && thread.role === 'mentor' ? (
              <Answer thread={thread} />
            ) : (
              <p className="border-t border-line p-5 text-body sm:px-6">
                {t(`mentoring.state.${thread.status}`, { name: thread.other.firstname })}
              </p>
            )}
          </>
        )}
      </PageState>
    </section>
  );
}
