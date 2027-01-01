import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import type { Resource } from '@/entities/document';
import { Input } from '@/shared/ui/Input';

const SEARCH_FROM = 8;

/** A list of files. Long lists get a search field. */
export function SearchableList<T extends Resource>({ items, children }: { items: T[]; children: (item: T) => ReactNode }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const shown = items.filter((item) => `${item.title} ${item.description ?? ''}`.toLowerCase().includes(wanted));
  return (
    <div className="space-y-4">
      {items.length >= SEARCH_FROM && (
        <Input
          id="resource-search"
          type="search"
          aria-label={t('resources.search')}
          placeholder={t('resources.search')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        />
      )}
      {shown.length === 0 ? (
        <p className="text-body">{t('resources.noMatch')}</p>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">{shown.map(children)}</ul>
      )}
    </div>
  );
}
