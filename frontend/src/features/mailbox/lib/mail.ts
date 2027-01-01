import { Archive, Inbox, Send, Star } from 'lucide-react';
import type { MailFolder, MailItem, RecipientOption } from '../model/types';

export const FOLDERS: Array<{ key: MailFolder; icon: typeof Inbox }> = [
  { key: 'inbox', icon: Inbox },
  { key: 'sent', icon: Send },
  { key: 'drafts', icon: Archive },
  { key: 'favorites', icon: Star },
];

export const MAX_COMPOSE_ATTACHMENTS = 5;

export const recipientKey = (recipient: Pick<RecipientOption, 'type' | 'id'>) =>
  `${recipient.type}:${recipient.id}`;

export const dedupeRecipients = (rows: RecipientOption[]) => {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = recipientKey(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const matchesActiveFolder = (item: MailItem, activeFolder: MailFolder) =>
  activeFolder === 'favorites' ? item.starred : item.folder === activeFolder;

/** Moderation does not apply to admins or system senders. */
export const canModerateSender = (item: MailItem) =>
  item.sender.type !== 'admin' && item.sender.type !== 'system';
