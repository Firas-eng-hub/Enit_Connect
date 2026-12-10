import { useTranslation } from 'react-i18next';
import { Download, FileText } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { Dialog, DialogFooter } from '@/shared/ui/Dialog';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type PreviewDialogModel = Pick<
  StudentDocumentsModel,
  | 'previewDoc'
  | 'setPreviewDoc'
  | 'handleOpenDoc'
>;

/** Preview dialog: inline image/PDF preview with a download fallback. */
export function PreviewDialog({ model }: { model: PreviewDialogModel }) {
  const { t } = useTranslation();
  const {
    previewDoc,
    setPreviewDoc,
    handleOpenDoc,
  } = model;

  return (
    <Dialog
      open={Boolean(previewDoc)}
      onClose={() => setPreviewDoc(null)}
      title={previewDoc?.title || t('documents.preview')}
      description={t('documents.previewDesc')}
      size="xl"
    >
      <div className="relative w-full" style={{ minHeight: '60vh' }}>
        {previewDoc?.link && (
          <>
            {previewDoc.mimeType?.startsWith('image/') || ['png', 'jpg', 'jpeg'].includes((previewDoc.extension || '').toLowerCase()) ? (
              <img
                src={previewDoc.link}
                alt={previewDoc.title}
                className="w-full h-auto max-h-[70vh] object-contain rounded-lg"
              />
            ) : (previewDoc.extension || '').toLowerCase() === 'pdf' ? (
              <iframe
                src={previewDoc.link}
                className="w-full h-[70vh] rounded-lg border border-gray-200"
                title={previewDoc.title}
              />
            ) : (
              <div className="flex items-center justify-center h-64 bg-gray-50 rounded-lg">
                <div className="text-center">
                  <FileText className="w-16 h-16 text-gray-300 mx-auto" />
                  <p className="mt-4 text-gray-500">{t('documents.noPreview')}</p>
                  <Button className="mt-4" onClick={() => handleOpenDoc(previewDoc)}>
                    {t('documents.downloadToView')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={() => setPreviewDoc(null)}>
          {t('documents.close')}
        </Button>
        {previewDoc?.link && (
          <Button onClick={() => handleOpenDoc(previewDoc)}>
            <Download className="w-4 h-4 mr-2" aria-hidden="true" />
            {t('documents.download')}
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
}
