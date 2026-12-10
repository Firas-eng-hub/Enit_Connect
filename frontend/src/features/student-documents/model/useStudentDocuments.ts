import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage, validateFile } from '@/shared/lib/utils';
import {
  DOCUMENT_EXTENSIONS,
  DOCUMENT_MAX_MB,
  DOCUMENT_MIME_TYPES,
  ROOT_EMPLACEMENT,
  buildFolderTree,
  flattenFolderTree,
  formatTags,
  getDocId,
  parseTags,
  type DocumentItem,
  type DocumentRequest,
} from '../lib/documents';
import { useDocumentUploads } from './useDocumentUploads';
import { useDocumentShare } from './useDocumentShare';
import { useDocumentVersions } from './useDocumentVersions';
import { useConfirm } from '@/shared/ui/ConfirmProvider';

/**
 * All state and handlers of the student Documents page: listing, filters,
 * folders, selection, inline edit, pagination and document requests, composed
 * with the upload queue, share dialog and versions dialog hooks.
 */
export function useStudentDocuments() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalDocuments, setTotalDocuments] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({ title: '', description: '', tags: '' });
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [, setRequestsError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [filters, setFilters] = useState({
    query: '',
    type: 'all',
    from: '',
    to: '',
    minSize: '',
    maxSize: '',
    tags: '',
    emplacement: ROOT_EMPLACEMENT,
  });
  const [folderName, setFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [isApplyingFilters, setIsApplyingFilters] = useState(false);

  const folderOptions = useMemo(() => {
    const folders = documents.filter((doc) => doc.type === 'folder');
    return [
      { value: ROOT_EMPLACEMENT, label: t('documents.root') },
      ...folders.map((folder) => ({
        value: `${folder.emplacement || ROOT_EMPLACEMENT}/${folder.title}`,
        label: folder.title,
      })),
    ];
  }, [documents, t]);

  const folderTree = useMemo(() => {
    const folders = documents.filter((doc) => doc.type === 'folder');
    return buildFolderTree(folders);
  }, [documents]);

  const flattenedFolders = useMemo(() => flattenFolderTree(folderTree), [folderTree]);

  const pinnedDocuments = useMemo(
    () => documents.filter((doc) => doc.pinned),
    [documents]
  );

  const recentDocuments = useMemo(() => {
    return documents
      .filter((doc) => doc.lastOpenedAt)
      .sort((a, b) => new Date(b.lastOpenedAt || 0).getTime() - new Date(a.lastOpenedAt || 0).getTime())
      .slice(0, 5);
  }, [documents]);

  // Filter documents to show only those in the current folder
  const currentFolderDocuments = useMemo(() => {
    return documents.filter((doc) => {
      const docEmplacement = doc.emplacement || ROOT_EMPLACEMENT;
      return docEmplacement === filters.emplacement;
    });
  }, [documents, filters.emplacement]);

  const fetchDocuments = async (applyFilters = true, targetPage = page, targetPageSize = pageSize) => {
    setLoading(true);
    setError(null);
    try {
      const params = applyFilters
        ? {
            q: filters.query || undefined,
            type: filters.type !== 'all' ? filters.type : undefined,
            from: filters.from || undefined,
            to: filters.to || undefined,
            minSize: filters.minSize ? Number(filters.minSize) * 1024 : undefined,
            maxSize: filters.maxSize ? Number(filters.maxSize) * 1024 : undefined,
            tags: filters.tags || undefined,
            emplacement: filters.emplacement !== ROOT_EMPLACEMENT ? filters.emplacement : ROOT_EMPLACEMENT,
            page: targetPage,
            pageSize: targetPageSize,
          }
        : { page: targetPage, pageSize: targetPageSize };
      const response = await httpClient.get('/api/student/documents', { params });
      const payload = response.data?.items
        ? response.data
        : {
            items: response.data || [],
            total: response.data?.length || 0,
            page: targetPage,
            pageSize: targetPageSize,
          };
      setDocuments(payload.items || []);
      setTotalDocuments(payload.total || 0);
      setPage(payload.page || targetPage);
      setPageSize(payload.pageSize || targetPageSize);
    } catch (err) {
      console.error('Failed to fetch documents:', err);
      setError(getApiErrorMessage(err, t('documents.fetchFailed')));
      setDocuments([]);
      setTotalDocuments(0);
    } finally {
      setLoading(false);
      setIsApplyingFilters(false);
    }
  };

  const uploadsModel = useDocumentUploads({ emplacement: filters.emplacement, setError, setDocuments });
  const shareModel = useDocumentShare({ fetchDocuments: () => fetchDocuments() });
  const versionsModel = useDocumentVersions({ setDocuments });

  useEffect(() => {
    fetchDocuments();
    fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refetch when folder changes
  useEffect(() => {
    setPage(1);
    fetchDocuments(true, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.emplacement]);

  const fetchRequests = async () => {
    try {
      const response = await httpClient.get('/api/student/document-requests');
      setRequests(response.data || []);
    } catch (err) {
      setRequestsError(getApiErrorMessage(err, t('documents.requestsFailed')));
    }
  };

  const handleRequestStatus = async (requestId: string, status: string) => {
    try {
      const response = await httpClient.patch(`/api/student/document-requests/${requestId}`, { status });
      setRequests((prev) =>
        prev.map((request) => (request.id === requestId ? response.data : request))
      );
    } catch (err) {
      setRequestsError(getApiErrorMessage(err, t('documents.requestUpdateFailed')));
    }
  };

  const handleTogglePin = async (doc: DocumentItem) => {
    try {
      const response = await httpClient.patch(`/api/student/documents/${getDocId(doc)}/pin`, {
        pinned: !doc.pinned,
      });
      setDocuments((prev) =>
        prev.map((item) => (getDocId(item) === getDocId(doc) ? response.data : item))
      );
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.pinFailed')));
    }
  };

  const handleOpenDoc = async (doc: DocumentItem) => {
    if (doc.quarantined || doc.scanStatus === 'infected') {
      setError(t('documents.stillScanning'));
      return;
    }
    if (!doc.link) return;
    try {
      const response = await httpClient.post(`/api/student/documents/${getDocId(doc)}/open`);
      setDocuments((prev) =>
        prev.map((item) => (getDocId(item) === getDocId(doc) ? response.data : item))
      );
    } catch {
      // ignore
    } finally {
      window.open(doc.link || undefined, '_blank', 'noopener,noreferrer');
    }
  };

  const handleReplaceFile = async (doc: DocumentItem, file: File | null) => {
    if (!file) return;
    const validationError = validateFile(file, {
      maxSizeMB: DOCUMENT_MAX_MB,
      allowedMimeTypes: DOCUMENT_MIME_TYPES,
      allowedExtensions: DOCUMENT_EXTENSIONS,
      label: 'document',
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    try {
      const response = await httpClient.post(`/api/student/documents/${getDocId(doc)}/replace`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDocuments((prev) =>
        prev.map((item) => (getDocId(item) === getDocId(doc) ? response.data : item))
      );
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.replaceFailed')));
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === currentFolderDocuments.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(currentFolderDocuments.map((doc) => getDocId(doc)));
    }
  };

  const toggleSelect = (docId: string) => {
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleDelete = async (docId: string) => {
    if (!(await confirm({ title: t('documents.confirmDelete'), confirmLabel: t('common.delete') }))) return;
    try {
      await httpClient.delete(`/api/student/documents/${docId}`);
      setDocuments((prev) => prev.filter((doc) => getDocId(doc) !== docId));
      setSelectedIds((prev) => prev.filter((id) => id !== docId));
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.deleteFailed')));
    }
  };

  const handleBatchDelete = async () => {
    if (!selectedIds.length || !(await confirm({ title: t('documents.confirmDeleteSelected'), confirmLabel: t('common.delete') }))) return;
    try {
      await httpClient.post('/api/student/documents/batch-delete', { ids: selectedIds });
      setDocuments((prev) => prev.filter((doc) => !selectedIds.includes(getDocId(doc))));
      setSelectedIds([]);
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.deleteManyFailed')));
    }
  };

  const handleBatchDownload = async () => {
    if (!selectedIds.length) return;
    try {
      const response = await httpClient.post(
        '/api/student/documents/batch-download',
        { ids: selectedIds },
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'documents.zip');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.downloadFailed')));
    }
  };

  const handleMoveToFolder = async (targetEmplacement: string) => {
    if (!selectedIds.length) return;
    try {
      await Promise.all(
        selectedIds.map((id) =>
          httpClient.patch(`/api/student/documents/${id}`, { emplacement: targetEmplacement })
        )
      );
      setSelectedIds([]);
      fetchDocuments();
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.moveFailed')));
    }
  };

  const handleStartEdit = (doc: DocumentItem) => {
    setEditingId(getDocId(doc));
    setEditValues({
      title: doc.title,
      description: doc.description || '',
      tags: formatTags(doc.tags || []),
    });
  };

  const handleSaveEdit = async (doc: DocumentItem) => {
    try {
      const response = await httpClient.patch(`/api/student/documents/${getDocId(doc)}`, {
        title: editValues.title,
        description: editValues.description,
        tags: parseTags(editValues.tags),
      });
      setDocuments((prev) =>
        prev.map((item) => (getDocId(item) === getDocId(doc) ? response.data : item))
      );
      setEditingId(null);
    } catch (err) {
      setError(getApiErrorMessage(err, t('documents.updateFailed')));
    }
  };

  const handleCreateFolder = async () => {
    if (!folderName.trim()) {
      setFolderError(t('documents.folderRequired'));
      return;
    }
    setFolderError(null);
    setIsCreatingFolder(true);

    try {
      const response = await httpClient.post('/api/student/documents/folders', {
        title: folderName.trim(),
        emplacement: filters.emplacement !== ROOT_EMPLACEMENT ? filters.emplacement : ROOT_EMPLACEMENT,
      });
      setDocuments((prev) => [response.data, ...prev]);
      setFolderName('');
    } catch (err) {
      setFolderError(getApiErrorMessage(err, t('documents.folderFailed')));
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleApplyFilters = () => {
    setIsApplyingFilters(true);
    setPage(1);
    fetchDocuments(true, 1);
  };

  const handleResetFilters = () => {
    setFilters({
      query: '',
      type: 'all',
      from: '',
      to: '',
      minSize: '',
      maxSize: '',
      tags: '',
      emplacement: ROOT_EMPLACEMENT,
    });
    setIsApplyingFilters(true);
    setPage(1);
    fetchDocuments(false, 1);
  };

  // Pagination based on current folder documents
  const currentFolderTotal = currentFolderDocuments.length;
  const totalPages = Math.max(1, Math.ceil(currentFolderTotal / pageSize));
  const pageStart = currentFolderTotal === 0 ? 0 : (page - 1) * pageSize + 1;
  const pageEnd = Math.min(page * pageSize, currentFolderTotal);

  // Get paginated documents for current folder
  const paginatedDocuments = useMemo(() => {
    const start = (page - 1) * pageSize;
    return currentFolderDocuments.slice(start, start + pageSize);
  }, [currentFolderDocuments, page, pageSize]);

  const handlePageChange = (nextPage: number) => {
    const safePage = Math.min(Math.max(1, nextPage), totalPages);
    setPage(safePage);
  };

  const handlePageSizeChange = (value: number) => {
    const safeSize = Math.min(Math.max(5, value), 50);
    setPageSize(safeSize);
    setPage(1);
  };

  return {
    ...uploadsModel,
    ...shareModel,
    ...versionsModel,
    documents,
    loading,
    error,
    totalDocuments,
    requests,
    handleRequestStatus,
    folderOptions,
    flattenedFolders,
    pinnedDocuments,
    recentDocuments,
    currentFolderDocuments,
    paginatedDocuments,
    filters,
    setFilters,
    isApplyingFilters,
    handleApplyFilters,
    handleResetFilters,
    folderName,
    setFolderName,
    folderError,
    isCreatingFolder,
    handleCreateFolder,
    selectedIds,
    toggleSelect,
    toggleSelectAll,
    handleDelete,
    handleBatchDelete,
    handleBatchDownload,
    handleMoveToFolder,
    editingId,
    setEditingId,
    editValues,
    setEditValues,
    handleStartEdit,
    handleSaveEdit,
    previewDoc,
    setPreviewDoc,
    handleOpenDoc,
    handleTogglePin,
    handleReplaceFile,
    page,
    pageSize,
    totalPages,
    pageStart,
    pageEnd,
    currentFolderTotal,
    handlePageChange,
    handlePageSizeChange,
  };
}

export type StudentDocumentsModel = ReturnType<typeof useStudentDocuments>;
