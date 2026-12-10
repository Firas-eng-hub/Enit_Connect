import { useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { getDocId, type DocumentItem, type DocumentVersion } from '../lib/documents';

type UseDocumentVersionsOptions = {
  setDocuments: Dispatch<SetStateAction<DocumentItem[]>>;
};

/** Versions dialog state: loading a document's versions and restoring one. */
export function useDocumentVersions({ setDocuments }: UseDocumentVersionsOptions) {
  const { t } = useTranslation();
  const [versionsDoc, setVersionsDoc] = useState<DocumentItem | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);

  const handleOpenVersions = async (doc: DocumentItem) => {
    setVersionsDoc(doc);
    setVersionsError(null);
    setIsLoadingVersions(true);
    try {
      const response = await httpClient.get(`/api/student/documents/${getDocId(doc)}/versions`);
      setVersions(response.data || []);
    } catch (err) {
      setVersionsError(getApiErrorMessage(err, t('documents.versionsFailed')));
    } finally {
      setIsLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!versionsDoc) return;
    try {
      const response = await httpClient.post(
        `/api/student/documents/${getDocId(versionsDoc)}/versions/${versionId}/restore`
      );
      setDocuments((prev) =>
        prev.map((item) => (getDocId(item) === getDocId(versionsDoc) ? response.data : item))
      );
      setVersionsDoc(null);
    } catch (err) {
      setVersionsError(getApiErrorMessage(err, t('documents.restoreFailed')));
    }
  };

  return {
    versionsDoc,
    setVersionsDoc,
    versions,
    versionsError,
    isLoadingVersions,
    handleOpenVersions,
    handleRestoreVersion,
  };
}

export type DocumentVersionsModel = ReturnType<typeof useDocumentVersions>;
