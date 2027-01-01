import { useTranslation } from 'react-i18next';
import { Download, Eye } from 'lucide-react';
import { downloadName, fileUrl, type StoredFile } from '@/entities/document';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { FilePreviewDialog } from './FilePreviewDialog';
import { canPreview, useFilePreview } from './useFilePreview';

/** "Open" (pictures and PDF) and "Download" for one file. */
export function FileActions({ file }: { file: StoredFile }) {
  const { t } = useTranslation();
  const { preview, loadingLink, error, open, close } = useFilePreview();
  const url = fileUrl(file);
  if (!url) return null;
  return (
    <>
      {canPreview(file) && (
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<Eye className="h-4 w-4" />}
          onClick={() => open(file)}
          disabled={loadingLink !== null}
          aria-label={t('documents.openNamed', { title: file.title })}
        >
          {t('documents.open')}
        </Button>
      )}
      <a
        href={url}
        download={downloadName(file)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('documents.downloadNamed', { title: file.title })}
        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-surface px-3 text-sm font-medium text-ink hover:border-neutral-400 hover:bg-canvas"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {t('documents.download')}
      </a>
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
      <FilePreviewDialog preview={preview} onClose={close} />
    </>
  );
}
