import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AUDIENCES, DOCUMENT_ACCEPT, checkFile, usePublishResource, type Audience } from '@/entities/document';
import { formatFileSize, getApiErrorMessage } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { useToastHelpers } from '@/shared/ui/Toast';

// Same limit as Backend/helpers/admin-document-upload.js.
const MAX_BYTES = 10 * 1024 * 1024;

export function PublishDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const publish = usePublishResource();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState<Audience>('students');

  const pick = (next: File | undefined) => {
    if (!next) return;
    const reason = checkFile(next, MAX_BYTES);
    setFileError(reason);
    setFile(reason ? null : next);
    if (!reason && !title.trim()) setTitle(next.name.replace(/\.[^.]+$/, ''));
  };

  return (
    <Dialog open onClose={onClose} title={t('resources.publish')} size="lg">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!file || !title.trim()) return;
          publish.mutate(
            { file, title: title.trim(), description: description.trim(), accessLevel: audience },
            {
              onSuccess: () => {
                toast.success(t('resources.published', { title: title.trim() }));
                onClose();
              },
            }
          );
        }}
      >
        {publish.isError && <Alert variant="danger">{getApiErrorMessage(publish.error, t('documents.uploadFailed'))}</Alert>}
        <div>
          <label htmlFor="resource-file" className="mb-1.5 block text-sm font-medium text-ink">{t('resources.file')}</label>
          <input
            id="resource-file"
            type="file"
            accept={DOCUMENT_ACCEPT}
            aria-describedby="resource-file-hint"
            onChange={(event) => pick(event.target.files?.[0])}
            className="w-full text-sm text-body file:me-3 file:h-9 file:cursor-pointer file:rounded-md file:border file:border-solid file:border-neutral-300 file:bg-surface file:px-4 file:text-sm file:font-medium file:text-ink hover:file:bg-canvas"
          />
          <p id="resource-file-hint" className={fileError ? 'mt-1.5 text-sm text-danger-600' : 'mt-1.5 text-sm text-muted-foreground'}>
            {fileError ?? t('documents.uploadHint', { max: formatFileSize(MAX_BYTES) })}
          </p>
        </div>
        <Input id="resource-title" label={t('documents.name')} value={title} maxLength={255} onChange={(event) => setTitle(event.target.value)} />
        <Textarea id="resource-description" label={t('resources.description')} value={description} maxLength={1000} rows={3} onChange={(event) => setDescription(event.target.value)} />
        <Select
          id="resource-audience"
          label={t('resources.audience')}
          value={audience}
          onChange={(event) => setAudience(event.target.value as Audience)}
          options={AUDIENCES.map((value) => ({ value, label: t(`resources.audiences.${value}`) }))}
        />
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={publish.isPending} disabled={!file || !title.trim()}>{t('resources.publish')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
