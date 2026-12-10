import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { getDocId, type DocumentItem } from '../lib/documents';

type UseDocumentShareOptions = {
  /** Reloads the document list after a successful share. */
  fetchDocuments: () => Promise<void>;
};

/** Share dialog state: form, submission and the resulting share link. */
export function useDocumentShare({ fetchDocuments }: UseDocumentShareOptions) {
  const { t } = useTranslation();
  const [shareDoc, setShareDoc] = useState<DocumentItem | null>(null);
  const [shareForm, setShareForm] = useState({
    visibility: 'private',
    studentRecipients: '',
    companyRecipients: '',
    expiresInDays: '7',
    password: '',
    createLink: true,
  });
  const [shareResult, setShareResult] = useState<{ shareUrl?: string; expiresAt?: string; requiresPassword?: boolean } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  const handleOpenShare = (doc: DocumentItem) => {
    setShareDoc(doc);
    setShareForm({
      visibility: doc.accessLevel || 'private',
      studentRecipients: '',
      companyRecipients: '',
      expiresInDays: '7',
      password: '',
      createLink: true,
    });
    setShareResult(null);
    setShareError(null);
  };

  const buildRecipients = () => {
    const studentIds = shareForm.studentRecipients
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
      .map((id) => ({ id, type: 'student' }));
    const companyIds = shareForm.companyRecipients
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
      .map((id) => ({ id, type: 'company' }));
    return [...studentIds, ...companyIds];
  };

  const handleShareSubmit = async () => {
    if (!shareDoc) return;
    setIsSharing(true);
    setShareError(null);
    setShareResult(null);

    const expiresAt = shareForm.expiresInDays
      ? new Date(Date.now() + Number(shareForm.expiresInDays) * 24 * 60 * 60 * 1000).toISOString()
      : null;

    try {
      const response = await httpClient.post(`/api/student/documents/${getDocId(shareDoc)}/share`, {
        visibility: shareForm.visibility,
        recipients: buildRecipients(),
        expiresAt,
        password: shareForm.password || undefined,
        createLink: shareForm.createLink,
      });

      setShareResult(response.data?.share || null);
      fetchDocuments();
    } catch (err) {
      setShareError(getApiErrorMessage(err, t('documents.shareFailed')));
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopyShare = async () => {
    if (!shareResult?.shareUrl) return;
    await navigator.clipboard.writeText(shareResult.shareUrl);
  };

  return {
    shareDoc,
    setShareDoc,
    shareForm,
    setShareForm,
    shareResult,
    shareError,
    isSharing,
    handleOpenShare,
    handleShareSubmit,
    handleCopyShare,
  };
}

export type DocumentShareModel = ReturnType<typeof useDocumentShare>;
