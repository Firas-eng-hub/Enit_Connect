import { useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { DOCUMENT_ACCEPT, checkFile, useUploadDocument, type StudentLibrary } from '@/entities/document';
import { cn, formatFileSize } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { uploadErrorMessage } from '../lib/uploadError';

/** Drop files or pick them. They are sent one after the other. */
export function UploadArea({ limits, full }: { limits: StudentLibrary['limits']; full: boolean }) {
  const { t } = useTranslation();
  const upload = useUploadDocument();
  const [current, setCurrent] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const disabled = full || current !== null;

  const send = async (files: File[]) => {
    const failed: string[] = [];
    setErrors([]);
    for (const file of files) {
      setCurrent(file.name);
      const reason = checkFile(file, limits.fileBytes);
      if (reason) {
        failed.push(`${file.name}: ${reason}`);
        continue;
      }
      try {
        await upload.mutateAsync(file);
      } catch (err) {
        failed.push(`${file.name}: ${uploadErrorMessage(err)}`);
      }
    }
    setCurrent(null);
    setErrors(failed);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) void send(Array.from(event.dataTransfer.files));
  };

  return (
    <div className="space-y-3">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center rounded-lg border border-dashed px-6 py-8 text-center transition-colors',
          'focus-within:ring-2 focus-within:ring-gold/40',
          dragging ? 'border-ink bg-primary-50' : 'border-neutral-400 bg-surface',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:border-ink'
        )}
      >
        <Upload className="h-5 w-5 text-neutral-500" aria-hidden="true" />
        <span className="mt-2 font-medium text-ink" aria-live="polite">
          {current ? t('documents.uploading', { name: current }) : t(full ? 'documents.full' : 'documents.dropHere')}
        </span>
        <span className="mt-1 text-sm text-muted-foreground">
          {full ? t('documents.fullHint') : t('documents.uploadHint', { max: formatFileSize(limits.fileBytes) })}
        </span>
        <input
          type="file"
          multiple
          className="sr-only"
          accept={DOCUMENT_ACCEPT}
          disabled={disabled}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            void send(files);
          }}
        />
      </label>
      {errors.length > 0 && (
        <Alert variant="danger" onClose={() => setErrors([])}>
          {errors.map((message) => <p key={message}>{message}</p>)}
        </Alert>
      )}
    </div>
  );
}
