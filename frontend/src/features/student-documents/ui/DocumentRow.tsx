import { useTranslation } from 'react-i18next';
import { Download, Eye, FileText, Folder, History, Pencil, Replace, Send, Star, Trash2 } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { cn, formatFileSize } from '@/shared/lib/utils';
import { getDocId, isPreviewable, type DocumentItem } from '../lib/documents';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

export type DocumentRowModel = Pick<
  StudentDocumentsModel,
  | 'selectedIds'
  | 'toggleSelect'
  | 'editingId'
  | 'setEditingId'
  | 'editValues'
  | 'setEditValues'
  | 'handleSaveEdit'
  | 'handleStartEdit'
  | 'setPreviewDoc'
  | 'handleOpenDoc'
  | 'handleTogglePin'
  | 'handleOpenShare'
  | 'handleReplaceFile'
  | 'handleOpenVersions'
  | 'handleDelete'
>;

type DocumentRowProps = {
  doc: DocumentItem;
  model: DocumentRowModel;
};

/** One row of the documents table: selection, title/inline edit, size and actions. */
export function DocumentRow({ doc, model }: DocumentRowProps) {
  const { t } = useTranslation();
  const {
    selectedIds,
    toggleSelect,
    editingId,
    setEditingId,
    editValues,
    setEditValues,
    handleSaveEdit,
    handleStartEdit,
    setPreviewDoc,
    handleOpenDoc,
    handleTogglePin,
    handleOpenShare,
    handleReplaceFile,
    handleOpenVersions,
    handleDelete,
  } = model;

  const docId = getDocId(doc);
  const isBlocked = Boolean(doc.quarantined || doc.scanStatus === 'infected');
  return (
    <div
      className={cn(
        'grid grid-cols-[auto_1fr_auto_auto] gap-4 items-center px-4 py-3 hover:bg-gray-50 transition-colors',
        selectedIds.includes(docId) && 'bg-primary-50'
      )}
    >
      <input
        type="checkbox"
        checked={selectedIds.includes(docId)}
        onChange={() => toggleSelect(docId)}
        className="w-4 h-4 rounded border-gray-300"
      />

      <div className="flex items-center gap-3 min-w-0">
        <div className={cn(
          'w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0',
          doc.type === 'folder' 
            ? 'bg-amber-100' 
            : 'bg-primary-50'
        )}>
          {doc.type === 'folder' ? (
            <Folder className="w-5 h-5 text-amber-600" />
          ) : doc.thumbnailUrl ? (
            <img src={doc.thumbnailUrl} alt="" className="w-full h-full object-cover rounded-lg" />
          ) : (
            <FileText className="w-5 h-5 text-primary-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {editingId === docId ? (
            <div className="space-y-2">
              <input
                value={editValues.title}
                onChange={(e) => setEditValues((prev) => ({ ...prev, title: e.target.value }))}
                placeholder={t('documents.titleField')}
                className="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm"
              />
              <input
                value={editValues.description}
                onChange={(e) => setEditValues((prev) => ({ ...prev, description: e.target.value }))}
                placeholder={t('documents.descriptionOptional')}
                className="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm"
              />
              <input
                value={editValues.tags}
                onChange={(e) => setEditValues((prev) => ({ ...prev, tags: e.target.value }))}
                placeholder={t('documents.tagsComma')}
                className="w-full px-2 py-1 border border-gray-200 rounded-lg text-sm"
              />
            </div>
          ) : (
            <>
              <div className="font-medium text-gray-900 truncate">{doc.title}</div>
              {doc.description && (
                <div className="text-xs text-gray-500 truncate">{doc.description}</div>
              )}
            </>
          )}
          <div className="flex items-center gap-2 mt-0.5">
            {doc.extension && (
              <span className="text-xs text-gray-400">{doc.extension}</span>
            )}
            {doc.pinned && <Star className="w-3 h-3 text-amber-500 fill-amber-500" />}
            {isBlocked && (
              <span className="text-xs text-amber-600 font-medium">{t('documents.scanning')}</span>
            )}
            {doc.tags?.slice(0, 2).map((tag) => (
              <span key={tag} className="text-xs bg-primary-100 text-primary-700 px-1.5 py-0.5 rounded">
                {tag}
              </span>
            ))}
            {doc.tags && doc.tags.length > 2 && (
              <span className="text-xs text-gray-400">+{doc.tags.length - 2} more</span>
            )}
          </div>
        </div>
      </div>

      <div className="text-sm text-gray-500">
        {doc.sizeBytes ? formatFileSize(doc.sizeBytes) : '—'}
      </div>

      <div className="flex items-center gap-1">
        {editingId === docId ? (
          <>
            <Button size="sm" onClick={() => handleSaveEdit(doc)}>{t('documents.save')}</Button>
            <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>{t('documents.cancel')}</Button>
          </>
        ) : (
          <>
            {/* Preview button - only for previewable files */}
            {doc.type === 'file' && isPreviewable(doc) && doc.link && (
              <button
                onClick={() => setPreviewDoc(doc)}
                disabled={isBlocked}
                className={cn(
                  'p-2 rounded-lg transition',
                  isBlocked ? 'text-gray-300' : 'text-indigo-600 hover:bg-indigo-50'
                )}
                title={t('documents.preview')}
                aria-label={t('documents.preview')}
              >
                <Eye className="w-4 h-4" />
              </button>
            )}
            {doc.link && (
              <button
                onClick={() => handleOpenDoc(doc)}
                disabled={isBlocked}
                className={cn(
                  'p-2 rounded-lg transition',
                  isBlocked ? 'text-gray-300' : 'text-primary-600 hover:bg-primary-50'
                )}
                title={t('documents.download')}
                aria-label={t('documents.download')}
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => handleTogglePin(doc)}
              className={cn(
                'p-2 rounded-lg transition',
                doc.pinned ? 'text-amber-500 hover:bg-amber-50' : 'text-gray-400 hover:bg-gray-100'
              )}
              title={doc.pinned ? t('documents.unpin') : t('documents.pin')}
              aria-label={doc.pinned ? t('documents.unpin') : t('documents.pin')}
            >
              <Star className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleOpenShare(doc)}
              disabled={isBlocked}
              className={cn(
                'p-2 rounded-lg transition',
                isBlocked ? 'text-gray-300' : 'text-emerald-600 hover:bg-emerald-50'
              )}
              title={t('documents.share')}
              aria-label={t('documents.share')}
            >
              <Send className="w-4 h-4" />
            </button>
            {/* Replace file button */}
            {doc.type === 'file' && (
              <label
                className={cn(
                  'p-2 rounded-lg transition cursor-pointer',
                  isBlocked ? 'text-gray-300' : 'text-orange-500 hover:bg-orange-50'
                )}
                title={t('documents.replaceFile')}
              >
                <Replace className="w-4 h-4" />
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => handleReplaceFile(doc, e.target.files?.[0] || null)}
                  disabled={isBlocked}
                />
              </label>
            )}
            {doc.type === 'file' && (
              <button
                onClick={() => handleOpenVersions(doc)}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition"
                title={t('documents.versions')}
                aria-label={t('documents.versions')}
              >
                <History className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => handleStartEdit(doc)}
              className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition"
              title={t('documents.edit')}
              aria-label={t('documents.edit')}
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleDelete(docId)}
              className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition"
              title={t('documents.delete')}
              aria-label={t('documents.delete')}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
