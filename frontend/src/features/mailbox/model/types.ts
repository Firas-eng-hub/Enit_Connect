import type { StoredFile } from '@/entities/document';

export type MailFolder = 'inbox' | 'sent' | 'drafts' | 'favorites';
export type MailRole = 'student' | 'company' | 'admin';
export type RecipientRole = MailRole | 'group';
export type RecipientFilter = 'all' | MailRole;

export interface MailUser {
  id: string;
  type: MailRole | 'system';
  name: string;
  email: string | null;
}

export interface MailAttachment extends StoredFile {
  documentId: string;
}

export interface MailItem {
  id: string;
  messageId: string;
  folder: MailFolder;
  read: boolean;
  starred: boolean;
  subject: string;
  body: string;
  preview: string;
  sentAt: string;
  sender: MailUser;
  recipients: MailUser[];
  extra?: {
    attachments?: MailAttachment[];
    [key: string]: unknown;
  };
}

export interface RecipientOption {
  id: string;
  type: RecipientRole;
  name: string;
  /** Only admins get addresses. */
  email?: string;
  /** Tells two people with the same name apart: class and promotion, or the city of a company. */
  detail?: string | null;
  status?: string | null;
}

/** Shared feedback channel so every part of the mailbox reports to one banner. */
export interface MailFeedback {
  setError: (message: string | null) => void;
  setSuccess: (message: string | null) => void;
}

/** Router state of a link that opens the mailbox with a new message to someone. */
export interface ComposeLinkState {
  composeTo: RecipientOption;
}
