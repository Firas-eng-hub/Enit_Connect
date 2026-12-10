import { useTranslation } from 'react-i18next';
import { Clock, FileText, Send, Star, Upload } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { Alert } from '@/shared/ui/Alert';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type DocumentsHeaderModel = Pick<
  StudentDocumentsModel,
  | 'totalDocuments'
  | 'pinnedDocuments'
  | 'recentDocuments'
  | 'handleFileInput'
  | 'folderError'
  | 'error'
  | 'requests'
  | 'handleRequestStatus'
>;

/** Page header with counters and upload button, error alerts and the open document-requests banner. */
export function DocumentsHeader({ model }: { model: DocumentsHeaderModel }) {
  const { t } = useTranslation();
  const {
    totalDocuments,
    pinnedDocuments,
    recentDocuments,
    handleFileInput,
    folderError,
    error,
    requests,
    handleRequestStatus,
  } = model;

  return (
    <>
      {/* Header Section */}
      <div className="mb-6 pb-5 border-b border-line">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{t('documents.title')}</h1>
            <p className="text-muted-foreground mt-2">{t('documents.subtitle')}</p>
            <div className="flex items-center gap-6 mt-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <FileText className="w-5 h-5" />
                <span className="font-semibold text-ink">{totalDocuments}</span>
                <span>{t('documents.documentsCount')}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Star className="w-5 h-5 text-amber-400" />
                <span className="font-semibold text-ink">{pinnedDocuments.length}</span>
                <span>{t('documents.pinned')}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Clock className="w-5 h-5 text-emerald-400" />
                <span className="font-semibold text-ink">{recentDocuments.length}</span>
                <span>{t('documents.recent')}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <label className="px-4 py-2 bg-ink text-white rounded-md hover:bg-primary-800 transition-colors font-medium cursor-pointer flex items-center gap-2 justify-center text-sm">
              <Upload className="w-4 h-4" aria-hidden="true" />
              {t('documents.uploadFiles')}
              <input
                type="file"
                onChange={handleFileInput}
                className="hidden"
                multiple
              />
            </label>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {folderError && (
        <Alert variant="danger" className="text-sm rounded-xl">
          {folderError}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" className="text-sm rounded-xl">
          {error}
        </Alert>
      )}

      {/* Document Requests Banner - Only show if there are open requests */}
      {requests.filter(r => r.status === 'open').length > 0 && (
        <div className="bg-warning-50 border border-amber-200 rounded-2xl p-6">
          <div className="flex items-start gap-4">
            <div className="bg-primary-50 w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-primary-700">
              <Send className="w-6 h-6 text-primary-700" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-amber-900">You have {requests.filter(r => r.status === 'open').length} document request(s)</h3>
              <p className="text-amber-700 text-sm mt-1">{t('documents.requestsWaiting')}</p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {requests.filter(r => r.status === 'open').slice(0, 2).map((request) => (
              <div key={request.id} className="bg-white rounded-xl p-4 border border-amber-100">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-900">{request.title}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {request.due_date && `Due: ${new Date(request.due_date).toLocaleDateString()}`}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => handleRequestStatus(request.id, 'fulfilled')}>
                      {t('documents.markFulfilled')}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleRequestStatus(request.id, 'declined')}>
                      {t('documents.decline')}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
