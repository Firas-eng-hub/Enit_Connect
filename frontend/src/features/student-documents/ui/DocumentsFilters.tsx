import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type DocumentsFiltersModel = Pick<
  StudentDocumentsModel,
  | 'filters'
  | 'setFilters'
  | 'isApplyingFilters'
  | 'handleApplyFilters'
  | 'handleResetFilters'
>;

/** Search row and advanced filters (type, dates, size, tags). */
export function DocumentsFilters({ model }: { model: DocumentsFiltersModel }) {
  const { t } = useTranslation();
  const {
    filters,
    setFilters,
    isApplyingFilters,
    handleApplyFilters,
    handleResetFilters,
  } = model;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4">
      {/* Search Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            value={filters.query}
            onChange={(event) => setFilters((prev) => ({ ...prev, query: event.target.value }))}
            placeholder={t('documents.searchPlaceholder')}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 text-sm"
          />
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <Button onClick={handleApplyFilters} disabled={isApplyingFilters}>
            {isApplyingFilters ? t('documents.searching') : t('documents.search')}
          </Button>
          <Button variant="secondary" onClick={handleResetFilters}>
            {t('documents.reset')}
          </Button>
        </div>
      </div>

      {/* Advanced Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 pt-4 border-t border-gray-100">
        {/* Type Filter */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.type')}</label>
          <select
            value={filters.type}
            onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          >
            <option value="all">{t('documents.allTypes')}</option>
            <option value="file">{t('documents.files')}</option>
            <option value="folder">{t('documents.folders')}</option>
          </select>
        </div>

        {/* Date From */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.fromDate')}</label>
          <input
            type="date"
            value={filters.from}
            onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Date To */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.toDate')}</label>
          <input
            type="date"
            value={filters.to}
            onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Min Size */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.minSize')}</label>
          <input
            type="number"
            value={filters.minSize}
            onChange={(event) => setFilters((prev) => ({ ...prev, minSize: event.target.value }))}
            placeholder="0"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Max Size */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.maxSize')}</label>
          <input
            type="number"
            value={filters.maxSize}
            onChange={(event) => setFilters((prev) => ({ ...prev, maxSize: event.target.value }))}
            placeholder="10000"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          />
        </div>

        {/* Tags Filter */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">{t('documents.tags')}</label>
          <input
            type="text"
            value={filters.tags}
            onChange={(event) => setFilters((prev) => ({ ...prev, tags: event.target.value }))}
            placeholder={t('documents.tagsExample')}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-700 focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>
    </div>
  );
}
