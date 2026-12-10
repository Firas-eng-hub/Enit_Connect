import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/Button';
import { Alert } from '@/shared/ui/Alert';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import { formatFileSize } from '@/shared/lib/utils';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type VersionsDialogModel = Pick<
  StudentDocumentsModel,
  | 'versionsDoc'
  | 'setVersionsDoc'
  | 'versions'
  | 'versionsError'
  | 'isLoadingVersions'
  | 'handleRestoreVersion'
>;

/** Versions dialog: lists previous versions of a document and restores one. */
export function VersionsDialog({ model }: { model: VersionsDialogModel }) {
  const { t } = useTranslation();
  const {
    versionsDoc,
    setVersionsDoc,
    versions,
    versionsError,
    isLoadingVersions,
    handleRestoreVersion,
  } = model;

  return (
    <Dialog
      open={Boolean(versionsDoc)}
      onClose={() => setVersionsDoc(null)}
      title={t('documents.versionsTitle')}
      description={t('documents.versionsDesc')}
      size="md"
    >
      {versionsError && (
        <Alert variant="danger" className="text-sm rounded-xl">
          {versionsError}
        </Alert>
      )}
      {isLoadingVersions ? (
        <div className="py-6 text-center text-sm text-gray-500">{t('documents.loadingVersions')}</div>
      ) : versions.length === 0 ? (
        <div className="py-6 text-center text-sm text-gray-500">{t('documents.noVersions')}</div>
      ) : (
        <div className="space-y-3">
          {versions.map((version) => (
            <div key={version.id} className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-gray-800">Version {version.version}</div>
                  <div className="text-xs text-gray-500">
                    {version.createdAt
                      ? new Date(version.createdAt).toLocaleDateString()
                      : '—'}
                  </div>
                </div>
                <Button size="sm" onClick={() => handleRestoreVersion(version.id)}>
                  {t('documents.restore')}
                </Button>
              </div>
              <div className="mt-2 text-xs text-gray-500">
                {version.extension ? version.extension.toUpperCase() : 'FILE'} ·{' '}
                {version.sizeBytes ? formatFileSize(version.sizeBytes) : '—'}
              </div>
            </div>
          ))}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={() => setVersionsDoc(null)}>
          {t('documents.close')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
