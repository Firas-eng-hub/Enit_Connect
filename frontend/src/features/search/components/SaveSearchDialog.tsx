import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/Button';
import { Checkbox } from '@/shared/ui/Checkbox';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';

interface SaveSearchDialogProps {
  suggestedName: string;
  onClose: () => void;
  onSave: (search: { name: string; notify: boolean }) => Promise<void>;
}

export function SaveSearchDialog({ suggestedName, onClose, onSave }: SaveSearchDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(suggestedName);
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    await onSave({ name: name.trim(), notify });
    setSaving(false);
  };

  return (
    <Dialog open onClose={onClose} title={t('search.saveSearch')}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          id="search-name"
          label={t('search.searchName')}
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Checkbox
          id="search-alerts"
          label={t('search.alertMe')}
          description={t('search.alertHint')}
          checked={notify}
          onChange={(event) => setNotify(event.target.checked)}
        />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={!name.trim()} isLoading={saving}>{t('common.save')}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
