import { useTranslation } from 'react-i18next';
import { Bell, BellOff, X } from 'lucide-react';
import type { SavedSearch } from '@/entities/search/api';
import { cn } from '@/shared/lib/utils';

interface SavedSearchBarProps {
  searches: SavedSearch[];
  onRun: (search: SavedSearch) => void;
  onToggleAlerts: (search: SavedSearch) => void;
  onDelete: (search: SavedSearch) => void;
}

const iconButton = 'grid h-8 w-8 place-items-center rounded-md hover:bg-canvas';

/** The saved searches, each with its alerts switch. */
export function SavedSearchBar({ searches, onRun, onToggleAlerts, onDelete }: SavedSearchBarProps) {
  const { t } = useTranslation();
  if (searches.length === 0) return null;
  return (
    <section aria-labelledby="saved-searches" className="mb-6">
      <h2 id="saved-searches" className="mb-2 text-sm font-medium text-ink md:text-sm">{t('offers.savedSearches')}</h2>
      <ul className="flex flex-wrap gap-2">
        {searches.map((search) => {
          const Icon = search.notify ? Bell : BellOff;
          return (
            <li key={search.id} className="flex max-w-full items-center rounded-md border border-neutral-300 bg-surface p-0.5">
              <button
                type="button"
                onClick={() => onRun(search)}
                className="h-8 min-w-0 truncate rounded-md px-3 text-sm font-medium text-ink hover:bg-canvas"
              >
                {search.name}
              </button>
              <button
                type="button"
                aria-pressed={search.notify}
                aria-label={t(search.notify ? 'search.alertOn' : 'search.alertOff', { name: search.name })}
                onClick={() => onToggleAlerts(search)}
                className={cn(iconButton, search.notify ? 'text-gold-600' : 'text-neutral-400')}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t('search.deleteSavedSearch', { name: search.name })}
                onClick={() => onDelete(search)}
                className={cn(iconButton, 'text-neutral-500 hover:text-danger-600')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
