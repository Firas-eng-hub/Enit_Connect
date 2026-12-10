import { useTranslation } from 'react-i18next';
import { Copy, Link as LinkIcon } from 'lucide-react';
import { PasswordInput } from '@/shared/ui/PasswordInput';
import { Button } from '@/shared/ui/Button';
import { Alert } from '@/shared/ui/Alert';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type ShareDialogModel = Pick<
  StudentDocumentsModel,
  | 'shareDoc'
  | 'setShareDoc'
  | 'shareForm'
  | 'setShareForm'
  | 'shareResult'
  | 'shareError'
  | 'isSharing'
  | 'handleShareSubmit'
  | 'handleCopyShare'
>;

/** Share dialog: visibility, recipients, expiry, optional password and share link. */
export function ShareDialog({ model }: { model: ShareDialogModel }) {
  const { t } = useTranslation();
  const {
    shareDoc,
    setShareDoc,
    shareForm,
    setShareForm,
    shareResult,
    shareError,
    isSharing,
    handleShareSubmit,
    handleCopyShare,
  } = model;

  return (
    <Dialog
      open={Boolean(shareDoc)}
      onClose={() => setShareDoc(null)}
      title={t('documents.shareTitle')}
      description={t('documents.shareDesc')}
      size="lg"
    >
      <div className="space-y-4">
        {shareError && (
          <Alert variant="danger" className="text-sm rounded-xl">
            {shareError}
          </Alert>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="text-sm font-semibold text-gray-700">{t('documents.visibility')}</label>
            <select
              value={shareForm.visibility}
              onChange={(event) => setShareForm((prev) => ({ ...prev, visibility: event.target.value }))}
              className="mt-2 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
            >
              <option value="private">{t('documents.private')}</option>
              <option value="shared">{t('documents.shared')}</option>
              <option value="public">{t('documents.publicLink')}</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold text-gray-700">{t('documents.expiresDays')}</label>
            <input
              type="number"
              min="1"
              value={shareForm.expiresInDays}
              onChange={(event) => setShareForm((prev) => ({ ...prev, expiresInDays: event.target.value }))}
              className="mt-2 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
            />
          </div>
        </div>

        {shareForm.visibility === 'shared' && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-semibold text-gray-700">{t('documents.studentIds')}</label>
              <input
                value={shareForm.studentRecipients}
                onChange={(event) => setShareForm((prev) => ({ ...prev, studentRecipients: event.target.value }))}
                placeholder="id1, id2"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
              />
            </div>
            <div>
              <label className="text-sm font-semibold text-gray-700">{t('documents.companyIds')}</label>
              <input
                value={shareForm.companyRecipients}
                onChange={(event) => setShareForm((prev) => ({ ...prev, companyRecipients: event.target.value }))}
                placeholder="id1, id2"
                className="mt-2 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
              />
            </div>
          </div>
        )}

        {(shareForm.visibility === 'public' || shareForm.createLink) && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="text-sm font-semibold text-gray-700">{t('documents.passwordOptional')}</label>
              <PasswordInput
                autoComplete="new-password"
                wrapperClassName="mt-2"
                value={shareForm.password}
                onChange={(event) => setShareForm((prev) => ({ ...prev, password: event.target.value }))}
                className="mt-2 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-medium text-gray-700"
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input
                type="checkbox"
                checked={shareForm.createLink}
                onChange={(event) => setShareForm((prev) => ({ ...prev, createLink: event.target.checked }))}
              />
              <span className="text-sm text-gray-600">{t('documents.createLink')}</span>
            </div>
          </div>
        )}

        {shareResult?.shareUrl && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                <LinkIcon className="h-4 w-4" />
                {t('documents.linkReady')}
              </div>
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {t('documents.copy')}
              </button>
            </div>
            <p className="mt-2 break-all text-xs text-emerald-700">{shareResult.shareUrl}</p>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={() => setShareDoc(null)}>
          {t('documents.close')}
        </Button>
        <Button onClick={handleShareSubmit} isLoading={isSharing}>
          {t('documents.shareTitle')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
