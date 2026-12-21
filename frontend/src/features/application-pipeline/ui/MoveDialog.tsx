import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CompanyStatus } from '@/entities/application';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { Textarea } from '@/shared/ui/Textarea';

interface MoveDialogProps {
  /** "cancelInterview" also takes an optional message, so it shares the dialog. */
  action: CompanyStatus | 'cancelInterview' | null;
  name: string;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (message?: string) => void;
}

/** Confirms a move and lets the company add a few words. Remount per action to start empty. */
export function MoveDialog({ action, name, isSaving, onClose, onConfirm }: MoveDialogProps) {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  if (!action) return null;
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t(`pipeline.move.${action}.title`, { name })}
      description={t(`pipeline.move.${action}.body`, { name })}
    >
      <form
        className="pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(message.trim() || undefined);
        }}
      >
        <Textarea
          id="move-message"
          label={t('pipeline.move.messageLabel', { name })}
          placeholder={t(`pipeline.move.${action}.placeholder`)}
          value={message}
          maxLength={2000}
          rows={4}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={isSaving} variant={action === 'rejected' || action === 'cancelInterview' ? 'danger' : 'primary'}>
            {t(`pipeline.move.${action}.action`)}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
