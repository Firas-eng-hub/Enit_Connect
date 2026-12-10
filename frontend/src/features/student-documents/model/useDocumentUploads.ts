import axios from 'axios';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage, validateFile } from '@/shared/lib/utils';
import {
  DOCUMENT_EXTENSIONS,
  DOCUMENT_MAX_MB,
  DOCUMENT_MIME_TYPES,
  ROOT_EMPLACEMENT,
  type DocumentItem,
  type UploadItem,
} from '../lib/documents';

type UseDocumentUploadsOptions = {
  /** Folder the new uploads go to (the currently open folder). */
  emplacement: string;
  setError: Dispatch<SetStateAction<string | null>>;
  setDocuments: Dispatch<SetStateAction<DocumentItem[]>>;
};

/** Upload queue: validation, progress, pause/resume/retry and removal. */
export function useDocumentUploads({ emplacement, setError, setDocuments }: UseDocumentUploadsOptions) {
  const { t } = useTranslation();
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  const handleUploadFiles = (files: File[]) => {
    const validatedUploads: UploadItem[] = [];

    files.forEach((file) => {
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

      validatedUploads.push({
        id: crypto.randomUUID(),
        file,
        progress: 0,
        status: 'queued',
      });
    });

    if (validatedUploads.length) {
      setUploads((prev) => [...validatedUploads, ...prev]);
      validatedUploads.forEach((upload) => startUpload(upload.id, upload.file));
    }
  };

  const startUpload = async (uploadId: string, file?: File) => {
    setUploads((prev) =>
      prev.map((item) =>
        item.id === uploadId
          ? {
              ...item,
              status: 'uploading',
              error: undefined,
              controller: new AbortController(),
            }
          : item
      )
    );

    const uploadFile = file || uploads.find((item) => item.id === uploadId)?.file;
    if (!uploadFile) return;

    const controller = new AbortController();
    setUploads((prev) =>
      prev.map((item) => (item.id === uploadId ? { ...item, controller } : item))
    );

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('title', uploadFile.name);
    formData.append('emplacement', emplacement !== ROOT_EMPLACEMENT ? emplacement : ROOT_EMPLACEMENT);

    try {
      const response = await httpClient.post('/api/student/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
        onUploadProgress: (event) => {
          const progress = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
          setUploads((prev) =>
            prev.map((item) => (item.id === uploadId ? { ...item, progress } : item))
          );
        },
      });

      setDocuments((prev) => [response.data, ...prev]);
      setUploads((prev) =>
        prev.map((item) =>
          item.id === uploadId ? { ...item, status: 'done', progress: 100 } : item
        )
      );
    } catch (err: unknown) {
      if (axios.isCancel(err)) {
        setUploads((prev) =>
          prev.map((item) =>
            item.id === uploadId ? { ...item, status: 'paused' } : item
          )
        );
        return;
      }

      setUploads((prev) =>
        prev.map((item) =>
          item.id === uploadId
            ? { ...item, status: 'error', error: getApiErrorMessage(err, t('documents.uploadFailed')) }
            : item
        )
      );
    }
  };

  const handlePause = (uploadId: string) => {
    const upload = uploads.find((item) => item.id === uploadId);
    upload?.controller?.abort();
  };

  const handleResume = (uploadId: string) => {
    const upload = uploads.find((item) => item.id === uploadId);
    if (upload) {
      startUpload(uploadId, upload.file);
    }
  };

  const handleRemoveUpload = (uploadId: string) => {
    setUploads((prev) => prev.filter((item) => item.id !== uploadId));
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer.files.length) {
      handleUploadFiles(Array.from(event.dataTransfer.files));
    }
  };

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files?.length) {
      handleUploadFiles(Array.from(event.target.files));
    }
    event.target.value = '';
  };

  const handleClearCompleted = () => {
    setUploads((prev) => prev.filter((item) => item.status !== 'done'));
  };

  return {
    uploads,
    handlePause,
    handleResume,
    handleRemoveUpload,
    handleClearCompleted,
    handleDrop,
    handleFileInput,
  };
}

export type DocumentUploadsModel = ReturnType<typeof useDocumentUploads>;
