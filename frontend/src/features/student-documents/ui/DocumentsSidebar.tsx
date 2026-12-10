import { useTranslation } from 'react-i18next';
import { Clock, FileText, Folder, FolderPlus, Star } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { cn } from '@/shared/lib/utils';
import { getDocId } from '../lib/documents';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type DocumentsSidebarModel = Pick<
  StudentDocumentsModel,
  | 'folderName'
  | 'setFolderName'
  | 'handleCreateFolder'
  | 'isCreatingFolder'
  | 'flattenedFolders'
  | 'filters'
  | 'setFilters'
  | 'pinnedDocuments'
  | 'recentDocuments'
  | 'handleOpenDoc'
>;

/** Left column: create folder, folder tree, pinned and recent documents. */
export function DocumentsSidebar({ model }: { model: DocumentsSidebarModel }) {
  const { t } = useTranslation();
  const {
    folderName,
    setFolderName,
    handleCreateFolder,
    isCreatingFolder,
    flattenedFolders,
    filters,
    setFilters,
    pinnedDocuments,
    recentDocuments,
    handleOpenDoc,
  } = model;

  return (
    <div className="space-y-4">
      {/* Create Folder */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
          <FolderPlus className="w-4 h-4 text-primary-600" />
          {t('documents.createFolder')}
        </div>
        <div className="space-y-2">
          <input
            value={folderName}
            onChange={(event) => setFolderName(event.target.value)}
            placeholder={t('documents.folderName')}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
          <Button className="w-full" size="sm" onClick={handleCreateFolder} disabled={isCreatingFolder}>
            {isCreatingFolder ? t('documents.creating') : t('documents.create')}
          </Button>
        </div>
      </div>

      {/* Folder Tree */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
          <Folder className="w-4 h-4 text-amber-500" />
          {t('documents.folders')}
        </div>
        <div className="space-y-1 max-h-48 overflow-y-auto">
          {flattenedFolders.map(({ node, depth }, index) => (
            <button
              key={`${node.path}-${index}`}
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, emplacement: node.path }))}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition',
                filters.emplacement === node.path 
                  ? 'bg-primary-100 text-primary-700 font-semibold' 
                  : 'text-gray-600 hover:bg-gray-50'
              )}
              style={{ paddingLeft: `${8 + depth * 16}px` }}
            >
              <Folder className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">{node.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Pinned Documents */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
          <Star className="w-4 h-4 text-amber-500" />
          {t('documents.pinned')}
        </div>
        {pinnedDocuments.length === 0 ? (
          <p className="text-xs text-gray-400">{t('documents.noPinned')}</p>
        ) : (
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {pinnedDocuments.map((doc) => (
              <button
                key={getDocId(doc)}
                type="button"
                onClick={() => handleOpenDoc(doc)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 transition"
              >
                <FileText className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                <span className="truncate font-medium">{doc.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Recent Documents */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
          <Clock className="w-4 h-4 text-emerald-500" />
          {t('documents.recent')}
        </div>
        {recentDocuments.length === 0 ? (
          <p className="text-xs text-gray-400">{t('documents.noRecent')}</p>
        ) : (
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {recentDocuments.map((doc) => (
              <button
                key={getDocId(doc)}
                type="button"
                onClick={() => handleOpenDoc(doc)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs bg-gray-50 text-gray-700 hover:bg-gray-100 transition"
              >
                <span className="truncate font-medium">{doc.title}</span>
                <span className="text-gray-400 flex-shrink-0">
                  {doc.lastOpenedAt ? new Date(doc.lastOpenedAt).toLocaleDateString() : ''}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
