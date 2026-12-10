import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { ROOT_EMPLACEMENT } from '../lib/documents';
import type { StudentDocumentsModel } from '../model/useStudentDocuments';

type DocumentsBreadcrumbModel = Pick<
  StudentDocumentsModel,
  | 'filters'
  | 'setFilters'
>;

/** Breadcrumb of the currently open folder. */
export function DocumentsBreadcrumb({ model }: { model: DocumentsBreadcrumbModel }) {
  const { t } = useTranslation();
  const {
    filters,
    setFilters,
  } = model;

  return (
    <div className="flex items-center gap-1 text-sm text-gray-500 bg-white rounded-xl px-4 py-2 border border-gray-200">
      {filters.emplacement.split('/').map((segment, index, arr) => {
        const path = arr.slice(0, index + 1).join('/');
        return (
          <div key={path} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, emplacement: path || ROOT_EMPLACEMENT }))}
              className="px-2 py-1 text-xs font-semibold text-primary-600 hover:bg-primary-50 rounded-lg transition"
            >
              {!segment || segment === ROOT_EMPLACEMENT ? t('documents.root') : segment}
            </button>
            {index < arr.length - 1 && <ChevronRight className="w-3 h-3 text-gray-400" />}
          </div>
        );
      })}
    </div>
  );
}
