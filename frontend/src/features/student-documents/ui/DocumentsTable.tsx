import { useTranslation } from 'react-i18next';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { ROOT_EMPLACEMENT, getDocId } from '../lib/documents';
import { DocumentRow, type DocumentRowModel } from './DocumentRow';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type DocumentsTableModel = Pick<
  StudentDocumentsModel,
  | 'loading'
  | 'selectedIds'
  | 'handleBatchDownload'
  | 'handleBatchDelete'
  | 'handleMoveToFolder'
  | 'folderOptions'
  | 'currentFolderDocuments'
  | 'paginatedDocuments'
  | 'toggleSelectAll'
  | 'filters'
  | 'handleFileInput'
  | 'page'
  | 'pageSize'
  | 'totalPages'
  | 'pageStart'
  | 'pageEnd'
  | 'currentFolderTotal'
  | 'handlePageChange'
  | 'handlePageSizeChange'
> &
  DocumentRowModel;

/** Batch actions bar, loading/empty states, the documents table and pagination. */
export function DocumentsTable({ model }: { model: DocumentsTableModel }) {
  const { t } = useTranslation();
  const {
    loading,
    selectedIds,
    handleBatchDownload,
    handleBatchDelete,
    handleMoveToFolder,
    folderOptions,
    currentFolderDocuments,
    paginatedDocuments,
    toggleSelectAll,
    filters,
    handleFileInput,
    page,
    pageSize,
    totalPages,
    pageStart,
    pageEnd,
    currentFolderTotal,
    handlePageChange,
    handlePageSizeChange,
  } = model;

  return (
    <>
      {/* Batch Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-primary-50 border border-primary-200 px-4 py-3">
          <span className="text-sm font-semibold text-primary-700">{selectedIds.length} selected</span>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleBatchDownload} leftIcon={<Download className="w-4 h-4" />}>
              {t('documents.download')}
            </Button>
            <Button size="sm" variant="outline" onClick={handleBatchDelete} leftIcon={<Trash2 className="w-4 h-4" />}>
              {t('documents.delete')}
            </Button>
            <select
              defaultValue=""
              onChange={(event) => handleMoveToFolder(event.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white"
            >
              <option value="" disabled>{t('documents.moveTo')}</option>
              {folderOptions.map((folder) => (
                <option key={folder.value} value={folder.value}>{folder.label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Documents List */}
      {loading ? (
        <div className="flex items-center justify-center h-64 bg-white rounded-2xl border border-gray-200">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-600 mx-auto" />
            <p className="mt-4 text-sm text-gray-500">{t('documents.loading')}</p>
          </div>
        </div>
      ) : currentFolderDocuments.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center">
          <div className="bg-primary-50 w-10 h-10 mx-auto rounded-2xl flex items-center justify-center text-primary-700">
            <FileText className="w-5 h-5 text-primary-700" />
          </div>
          <h3 className="mt-6 text-base font-semibold text-gray-900">
            {filters.emplacement === ROOT_EMPLACEMENT ? t('documents.emptyTitle') : t('documents.folderEmpty')}
          </h3>
          <p className="mt-2 text-gray-600 max-w-sm mx-auto">
            {filters.emplacement === ROOT_EMPLACEMENT 
              ? t('documents.emptyBody')
              : t('documents.folderEmptyBody', { name: filters.emplacement.split('/').pop() })}
          </p>
          <label className="bg-ink mt-6 inline-flex items-center gap-2 px-4 py-2 text-white rounded-md font-medium cursor-pointer transition-colors hover:bg-primary-800 text-sm">
            <Upload className="w-4 h-4" aria-hidden="true" />
            {filters.emplacement === ROOT_EMPLACEMENT ? t('documents.uploadFirst') : t('documents.uploadToFolder')}
            <input type="file" onChange={handleFileInput} className="hidden" multiple />
          </label>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
          {/* Table Header */}
          <div className="grid grid-cols-[auto_1fr_auto_auto] gap-4 items-center px-4 py-3 bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500">
            <input
              type="checkbox"
              checked={paginatedDocuments.length > 0 && selectedIds.length === paginatedDocuments.length}
              onChange={toggleSelectAll}
              className="w-4 h-4 rounded border-gray-300"
            />
            <span>{t('documents.document')}</span>
            <span>{t('documents.size')}</span>
            <span className="text-right">{t('documents.actions')}</span>
          </div>

          {/* Document Rows */}
          <div className="divide-y divide-gray-100">
            {paginatedDocuments.map((doc) => (
              <DocumentRow key={getDocId(doc)} doc={doc} model={model} />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-gray-50 border-t border-gray-200">
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600">
                Showing {pageStart}-{pageEnd} of {currentFolderTotal}
              </span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="px-2 py-1 border border-gray-200 rounded-lg text-sm text-gray-700"
              >
                <option value={10}>10 per page</option>
                <option value={20}>20 per page</option>
                <option value={50}>50 per page</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handlePageChange(page - 1)}
                disabled={page <= 1}
              >
                {t('documents.previous')}
              </Button>
              <span className="text-sm text-gray-600 px-2">
                Page {page} of {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handlePageChange(page + 1)}
                disabled={page >= totalPages}
              >
                {t('documents.next')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
