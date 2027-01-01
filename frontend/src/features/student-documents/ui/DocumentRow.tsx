import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import {
  DOCUMENT_ACCEPT,
  checkFile,
  useDeleteDocument,
  useReplaceDocument,
  type StudentDocument,
} from '@/entities/document';
import { FileActions, FileLabel } from '@/features/file-preview';
import { formatDate, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { useToastHelpers } from '@/shared/ui/Toast';
import { uploadErrorMessage } from '../lib/uploadError';
import { RenameDialog } from './RenameDialog';

/** One file with everything that can be done to it. */
export function DocumentRow({ document, maxBytes }: { document: StudentDocument; maxBytes: number }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const picker = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(false);
  const replace = useReplaceDocument();
  const remove = useDeleteDocument();
  const { title } = document;

  const onReplace = (file: File | undefined) => {
    if (!file) return;
    const reason = checkFile(file, maxBytes);
    if (reason) return toast.error(reason);
    replace.mutate(
      { id: document.id, file },
      {
        onSuccess: () => toast.success(t('documents.replaced', { title })),
        onError: (err) => toast.error(uploadErrorMessage(err)),
      }
    );
  };

  const onDelete = async () => {
    const agreed = await confirm({
      title: t('documents.deleteTitle', { title }),
      description: t('documents.deleteBody'),
      confirmLabel: t('documents.delete'),
    });
    if (!agreed) return;
    remove.mutate(document.id, {
      onError: (err) => toast.error(getApiErrorMessage(err, t('documents.deleteFailed'))),
    });
  };

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center">
      <FileLabel file={document} detail={formatDate(document.updatedAt ?? document.createdAt)}>
        {document.quarantined && <p className="text-sm text-warning-800">{t('documents.blocked')}</p>}
      </FileLabel>
      <div className="flex flex-wrap items-center gap-2">
        <FileActions file={document} />
        <Button size="sm" variant="ghost" onClick={() => setRenaming(true)} leftIcon={<Pencil className="h-4 w-4" />} aria-label={t('documents.renameNamed', { title })}>
          {t('documents.rename')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => picker.current?.click()} isLoading={replace.isPending} leftIcon={<RefreshCw className="h-4 w-4" />} aria-label={t('documents.replaceNamed', { title })}>
          {t('documents.replace')}
        </Button>
        <Button size="sm" variant="ghost" className="text-danger-600 hover:bg-danger-50 hover:text-danger-700" onClick={onDelete} isLoading={remove.isPending} leftIcon={<Trash2 className="h-4 w-4" />} aria-label={t('documents.deleteNamed', { title })}>
          {t('documents.delete')}
        </Button>
        <input
          ref={picker}
          type="file"
          hidden
          accept={DOCUMENT_ACCEPT}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            onReplace(file);
          }}
        />
      </div>
      {renaming && <RenameDialog document={document} onClose={() => setRenaming(false)} />}
    </li>
  );
}
