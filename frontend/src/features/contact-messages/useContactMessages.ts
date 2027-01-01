import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { useToastHelpers } from '@/shared/ui/Toast';

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  date?: string;
  read?: boolean;
  archived?: boolean;
}

export const VIEWS = ['inbox', 'unread', 'archived'] as const;
export type MessageView = (typeof VIEWS)[number];
type Flags = { read?: boolean; archived?: boolean };

const isIn = (view: MessageView, message: ContactMessage) =>
  view === 'archived' ? Boolean(message.archived) : !message.archived && (view === 'inbox' || !message.read);

/** Messages sent through the public contact form: loading, finding, and changing them. */
export function useContactMessages() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const toast = useToastHelpers();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [view, setView] = useState<MessageView>('inbox');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const { data } = await httpClient.get('/api/admin/message?includeArchived=true');
      setMessages(Array.isArray(data) ? data : []);
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the request answers
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return messages.filter(
      (message) =>
        // The open message stays in the list, also when opening it just marked it as read.
        (isIn(view, message) || (view === 'unread' && message.id === openId && !message.archived)) &&
        (!term || `${message.name} ${message.email} ${message.message}`.toLowerCase().includes(term))
    );
  }, [messages, view, search, openId]);

  const update = async (ids: string[], flags: Flags) => {
    try {
      await httpClient.patch('/api/admin/message/bulk', { ids, ...flags });
      setMessages((all) => all.map((message) => (ids.includes(message.id) ? { ...message, ...flags } : message)));
      setChecked(new Set());
      if (flags.archived !== undefined && openId && ids.includes(openId)) setOpenId(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('messagesAdmin.updateFailed')));
    }
  };

  const markAllRead = async () => {
    try {
      await httpClient.patch('/api/admin/message/read-all');
      setMessages((all) => all.map((message) => (message.archived ? message : { ...message, read: true })));
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('messagesAdmin.updateFailed')));
    }
  };

  const remove = async (ids: string[]) => {
    const agreed = await confirm({ title: t('messagesAdmin.confirmDelete', { count: ids.length }), confirmLabel: t('common.delete') });
    if (!agreed) return;
    const results = await Promise.allSettled(ids.map((id) => httpClient.delete(`/api/admin/message/${id}`)));
    const gone = ids.filter((_, i) => results[i].status === 'fulfilled');
    setMessages((all) => all.filter((message) => !gone.includes(message.id)));
    setChecked(new Set());
    if (openId && gone.includes(openId)) setOpenId(null);
    if (gone.length < ids.length) toast.error(t('messagesAdmin.deleteFailed'));
  };

  const open = (message: ContactMessage) => {
    setOpenId(message.id);
    if (!message.read) void update([message.id], { read: true });
  };

  const show = (next: MessageView) => {
    setView(next);
    setOpenId(null);
    setChecked(new Set());
  };

  const toggle = (id: string) =>
    setChecked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return {
    messages,
    visible,
    status,
    view,
    search,
    checked,
    unread: messages.filter((message) => isIn('unread', message)).length,
    opened: messages.find((message) => message.id === openId) ?? null,
    load,
    show,
    setSearch,
    open,
    close: () => setOpenId(null),
    toggle,
    checkAll: () => setChecked(new Set(visible.map((message) => message.id))),
    uncheckAll: () => setChecked(new Set()),
    update,
    markAllRead,
    remove,
  };
}

export type ContactMessages = ReturnType<typeof useContactMessages>;
