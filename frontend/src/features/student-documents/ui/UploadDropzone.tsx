import { useTranslation } from 'react-i18next';
import { File, Pause, Play, RefreshCw, Upload, X } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { DOCUMENT_MAX_MB } from '../lib/documents';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type UploadDropzoneModel = Pick<
  StudentDocumentsModel,
  | 'uploads'
  | 'handleDrop'
  | 'handlePause'
  | 'handleResume'
  | 'handleRemoveUpload'
  | 'handleClearCompleted'
>;

/** Drag-and-drop upload area and the upload progress queue. */
export function UploadDropzone({ model }: { model: UploadDropzoneModel }) {
  const { t } = useTranslation();
  const {
    uploads,
    handleDrop,
    handlePause,
    handleResume,
    handleRemoveUpload,
    handleClearCompleted,
  } = model;

  return (
    <>
      {/* Quick Upload Area */}
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        className="bg-primary-50 rounded-2xl border-2 border-dashed border-primary-200 p-6 text-center hover:border-primary-400 hover:bg-primary-50/30 transition-colors cursor-pointer"
      >
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <div className="bg-primary-50 w-14 h-14 rounded-2xl flex items-center justify-center text-primary-700">
            <Upload className="w-7 h-7 text-primary-700" />
          </div>
          <div className="text-center sm:text-left">
            <h3 className="text-lg font-semibold text-gray-900">{t('documents.dropHere')}</h3>
            <p className="text-sm text-gray-500">
              {t('documents.uploadHint', { max: DOCUMENT_MAX_MB })}
            </p>
          </div>
        </div>
      </div>

      {/* Upload Progress Queue */}
      {uploads.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 bg-gray-50">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-semibold text-gray-700">Uploading {uploads.filter(u => u.status === 'uploading').length} file(s)</span>
            </div>
            <button
              type="button"
              onClick={handleClearCompleted}
              className="text-xs font-semibold text-gray-500 hover:text-gray-700"
            >
              {t('documents.clearCompleted')}
            </button>
          </div>
          <div className="divide-y divide-gray-100 max-h-48 overflow-y-auto">
            {uploads.map((upload) => (
              <div key={upload.id} className="px-6 py-3 flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                  <File className="w-5 h-5 text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-800 truncate">{upload.file.name}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-colors',
                          upload.status === 'error' ? 'bg-red-400' : upload.status === 'done' ? 'bg-emerald-500' : 'bg-primary-500'
                        )}
                        style={{ width: `${upload.progress}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-500 w-12 text-right">{upload.progress}%</span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {upload.status === 'uploading' && (
                    <button type="button" onClick={() => handlePause(upload.id)} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label={t('documents.pauseUpload')}>
                      <Pause className="w-4 h-4 text-gray-500" aria-hidden="true" />
                    </button>
                  )}
                  {upload.status === 'paused' && (
                    <button type="button" onClick={() => handleResume(upload.id)} className="p-1.5 rounded-lg hover:bg-primary-50" aria-label={t('documents.resumeUpload')}>
                      <Play className="w-4 h-4 text-primary-600" aria-hidden="true" />
                    </button>
                  )}
                  {upload.status === 'error' && (
                    <button onClick={() => handleResume(upload.id)} className="p-1.5 rounded-lg hover:bg-red-50" aria-label={t('common.retry')}>
                      <RefreshCw className="w-4 h-4 text-red-500" />
                    </button>
                  )}
                  <button type="button" onClick={() => handleRemoveUpload(upload.id)} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label={t('documents.removeUpload')}>
                    <X className="w-4 h-4 text-gray-400" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
