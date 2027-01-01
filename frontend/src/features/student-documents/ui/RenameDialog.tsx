import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRenameDocument, type StudentDocument } from '@/entities/document';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';

export function RenameDialog({ document, onClose }: { document: StudentDocument; onClose: () => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(document.title);
  const rename = useRenameDocument();
  return (
    <Dialog open onClose={onClose} title={t('documents.rename')}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) rename.mutate({ id: document.id, title: title.trim() }, { onSuccess: onClose });
        }}
      >
        <Input
          id="document-title"
          label={t('documents.name')}
          value={title}
          maxLength={255}
          onChange={(event) => setTitle(event.target.value)}
          error={rename.isError ? getApiErrorMessage(rename.error, t('documents.renameFailed')) : undefined}
        />
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={rename.isPending} disabled={!title.trim()}>{t('documents.save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
