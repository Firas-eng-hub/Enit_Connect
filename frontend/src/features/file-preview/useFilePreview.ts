import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { extensionOf, fileUrl, type StoredFile } from '@/entities/document';

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

export interface FilePreview {
  title: string;
  url: string;
  kind: 'image' | 'pdf' | 'other';
}

export const canPreview = (file: StoredFile) => ['pdf', ...IMAGE_EXTENSIONS].includes(extensionOf(file));

const kindOf = (mimeType: string, extension: string): FilePreview['kind'] => {
  if (mimeType.startsWith('image/') || IMAGE_EXTENSIONS.includes(extension)) return 'image';
  return mimeType.includes('pdf') || extension === 'pdf' ? 'pdf' : 'other';
};

/** Loads a file as a blob (so auth cookies apply) and exposes it to FilePreviewDialog. */
export function useFilePreview() {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [loadingLink, setLoadingLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Release the object URL whenever the preview changes or the view unmounts.
  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const open = async (file: StoredFile) => {
    const source = fileUrl(file);
    if (!source) return;
    setLoadingLink(file.link);
    setError(null);
    try {
      const response = await httpClient.get(source, { responseType: 'blob' });
      const blob = response.data as Blob;
      setPreview({
        title: file.title,
        url: URL.createObjectURL(blob),
        kind: kindOf(blob.type || file.mimeType || '', extensionOf(file)),
      });
    } catch (err) {
      setError(getApiErrorMessage(err, t('mailbox.previewFailed')));
    } finally {
      setLoadingLink(null);
    }
  };

  return { preview, loadingLink, error, open, close: () => setPreview(null) };
}
