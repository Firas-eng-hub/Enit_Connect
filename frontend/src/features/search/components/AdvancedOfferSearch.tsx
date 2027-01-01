import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
    Search as SearchIcon,
    Filter,
    ChevronDown,
    ChevronUp,
    Bell,
    Building2,
    Calendar,
} from 'lucide-react';
import { searchApi, type CompanyOption } from '@/entities/search/api';
import type { SearchFilters, SearchOffer, SavedSearch } from '@/entities/search/api';
import { cn, formatDate } from '@/shared/lib/utils';
import { useToastHelpers } from '@/shared/ui';
import { useOfferTypeLabel } from '@/features/offers/components';
import { SavedSearchBar } from './SavedSearchBar';
import { SaveSearchDialog } from './SaveSearchDialog';

const OFFER_TYPES = ['PFA', 'PFE', 'Intership', 'Job'];

const typeColors: Record<string, string> = {
    PFA: 'bg-blue-100 text-blue-700 border-blue-200',
    PFE: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    Intership: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    Job: 'bg-amber-100 text-amber-700 border-amber-200',
};

export function AdvancedOfferSearch() {
    const { t } = useTranslation();
    const toast = useToastHelpers();
    const typeLabel = useOfferTypeLabel();
    const [query, setQuery] = useState('');
    const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
    const [companyId, setCompanyId] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [activeOnly, setActiveOnly] = useState(false);
    const [showFilters, setShowFilters] = useState(false);

    const [results, setResults] = useState<SearchOffer[]>([]);
    const [totalCount, setTotalCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(0);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);

    const [companies, setCompanies] = useState<CompanyOption[]>([]);
    const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
    const [saving, setSaving] = useState(false);

    const PAGE_SIZE = 12;

    useEffect(() => {
        searchApi.listCompanies().then((res) => setCompanies(res.data || [])).catch(() => { });
        searchApi.listSaved().then((res) => setSavedSearches(res.data || [])).catch(() => { });
    }, []);

    const buildFilters = useCallback(
        (page = 0): SearchFilters => ({
            q: query || undefined,
            type: selectedTypes.length > 0 ? selectedTypes : undefined,
            companyId: companyId || undefined,
            dateFrom: dateFrom || undefined,
            dateTo: dateTo || undefined,
            active: activeOnly || undefined,
            sort: 'date',
            limit: PAGE_SIZE,
            offset: page * PAGE_SIZE,
        }),
        [query, selectedTypes, companyId, dateFrom, dateTo, activeOnly]
    );

    const performSearch = useCallback(
        async (page = 0, filters = buildFilters(page)) => {
            setLoading(true);
            setSearched(true);
            try {
                const res = await searchApi.advancedSearch(filters);
                setResults(res.data.offers);
                setTotalCount(res.data.totalCount);
                setCurrentPage(page);
            } catch (err) {
                console.error('Search failed:', err);
                setResults([]);
                setTotalCount(0);
            } finally {
                setLoading(false);
            }
        },
        [buildFilters]
    );

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        performSearch(0);
    };

    const toggleType = (type: string) => {
        setSelectedTypes((prev) =>
            prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
        );
    };

    const clearFilters = () => {
        setQuery('');
        setSelectedTypes([]);
        setCompanyId('');
        setDateFrom('');
        setDateTo('');
        setActiveOnly(false);
        setSearched(false);
        setResults([]);
    };

    const handleSave = async (search: { name: string; notify: boolean }) => {
        try {
            // The page of the results isn't part of the search.
            const filters = { ...buildFilters(0), limit: undefined, offset: undefined };
            const res = await searchApi.createSaved({ ...search, filters });
            setSavedSearches((prev) => [res.data, ...prev]);
            setSaving(false);
            if (search.notify) toast.success(t('search.alertsOn', { name: search.name }));
        } catch (err) {
            const full = (err as { response?: { data?: { code?: string } } })?.response?.data?.code === 'too_many';
            toast.error(t(full ? 'search.tooMany' : 'pagesMisc.searchSaveFailed'));
        }
    };

    const runSaved = (saved: SavedSearch) => {
        const f = saved.filters;
        setQuery(f.q || '');
        setSelectedTypes(Array.isArray(f.type) ? f.type : f.type ? [f.type] : []);
        setCompanyId(f.companyId || '');
        setDateFrom(f.dateFrom || '');
        setDateTo(f.dateTo || '');
        setActiveOnly(f.active || false);
        void performSearch(0, { ...f, sort: 'date', limit: PAGE_SIZE, offset: 0 });
    };

    const toggleAlerts = async (saved: SavedSearch) => {
        try {
            const res = await searchApi.updateSaved(saved.id, { notify: !saved.notify });
            setSavedSearches((prev) => prev.map((s) => (s.id === saved.id ? res.data : s)));
            toast.success(t(res.data.notify ? 'search.alertsOn' : 'search.alertsOff', { name: saved.name }));
        } catch {
            toast.error(t('pagesMisc.searchSaveFailed'));
        }
    };

    const deleteSaved = async ({ id }: SavedSearch) => {
        try {
            await searchApi.deleteSaved(id);
            setSavedSearches((prev) => prev.filter((s) => s.id !== id));
        } catch {
            toast.error(t('pagesMisc.searchDeleteFailed'));
        }
    };

    const totalPages = Math.ceil(totalCount / PAGE_SIZE);
    const hasActiveFilters = selectedTypes.length > 0 || companyId || dateFrom || dateTo || activeOnly;

    return (
        <div>
            <SavedSearchBar searches={savedSearches} onRun={runSaved} onToggleAlerts={toggleAlerts} onDelete={deleteSaved} />

            {/* Search form */}
            <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 border border-gray-200 mb-6">
                <div className="flex gap-3 mb-4">
                    <div className="relative flex-1">
                        <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t('search.offersPlaceholder')}
                            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 focus:outline-none transition-colors"
                        />
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowFilters(!showFilters)}
                        className={cn(
                            'flex items-center gap-2 px-4 py-3 border rounded-xl font-semibold transition-colors',
                            hasActiveFilters
                                ? 'border-primary-400 text-primary-700 bg-primary-50'
                                : 'border-gray-300 text-gray-600 hover:bg-gray-50'
                        )}
                    >
                        <Filter className="w-4 h-4" />
                        {t('search.filters')}
                        {hasActiveFilters && (
                            <span className="w-2 h-2 rounded-full bg-primary-500" />
                        )}
                        {showFilters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                </div>

                {/* Collapsible filters */}
                {showFilters && (
                    <div className="border-t border-gray-200 pt-4 space-y-4">
                        {/* Type checkboxes */}
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('search.offerType')}</label>
                            <div className="flex flex-wrap gap-2">
                                {OFFER_TYPES.map((type) => (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => toggleType(type)}
                                        className={cn(
                                            'px-3 py-1.5 rounded-lg text-sm font-semibold border transition-colors',
                                            selectedTypes.includes(type)
                                                ? typeColors[type]
                                                : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
                                        )}
                                    >
                                        {typeLabel(type)}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Company + date range */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">{t('search.company')}</label>
                                <select
                                    value={companyId}
                                    onChange={(e) => setCompanyId(e.target.value)}
                                    className="w-full px-3 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
                                >
                                    <option value="">{t('search.allCompanies')}</option>
                                    {companies.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">{t('search.postedAfter')}</label>
                                <input
                                    type="date"
                                    value={dateFrom}
                                    onChange={(e) => setDateFrom(e.target.value)}
                                    className="w-full px-3 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-2">{t('search.postedBefore')}</label>
                                <input
                                    type="date"
                                    value={dateTo}
                                    onChange={(e) => setDateTo(e.target.value)}
                                    className="w-full px-3 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                                />
                            </div>
                        </div>

                        {/* Active toggle */}
                        <label className="flex items-center gap-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={activeOnly}
                                onChange={(e) => setActiveOnly(e.target.checked)}
                                className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                            />
                            <span className="text-sm font-medium text-gray-700">{t('search.activeOnly')}</span>
                        </label>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="text-sm text-red-600 hover:text-red-700 font-medium"
                            >
                                {t('search.clearFilters')}
                            </button>
                        )}
                    </div>
                )}

                <div className="flex gap-3 mt-4">
                    <button
                        type="submit"
                        disabled={loading}
                        className="bg-ink flex-1 px-4 py-2 text-white rounded-md transition-colors font-medium disabled:opacity-50 hover:bg-primary-800 text-sm"
                    >
                        {loading ? t('search.searching') : t('search.searchOffers')}
                    </button>
                    {searched && (
                        <button
                            type="button"
                            onClick={() => setSaving(true)}
                            className="flex items-center gap-2 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium text-ink hover:bg-canvas"
                        >
                            <Bell className="w-4 h-4" aria-hidden="true" />
                            {t('search.saveSearch')}
                        </button>
                    )}
                </div>
            </form>

            {/* Results header */}
            {searched && !loading && (
                <div className="flex items-center justify-between mb-4">
                    <p className="text-sm font-semibold text-gray-700">
                        {t('offers.found', { count: totalCount })}
                    </p>
                </div>
            )}

            {/* Results grid */}
            {loading ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {[...Array(6)].map((_, i) => (
                        <div key={i} className="h-48 bg-gray-100 rounded-2xl animate-pulse" />
                    ))}
                </div>
            ) : searched && results.length === 0 ? (
                <div className="text-center py-16">
                    <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gray-100 mb-4">
                        <SearchIcon className="w-10 h-10 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">{t('search.noOffers')}</h3>
                    <p className="text-gray-600">{t('search.noOffersHint')}</p>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {results.map((offer) => (
                        <Link
                            key={offer.id}
                            to={`/user/offers?offer=${offer.id}`}
                            className="group bg-white rounded-2xl border border-gray-200 hover:border-primary-300 transition-colors overflow-hidden"
                        >
                            <div
                                className={cn(
                                    'h-1.5',
                                    offer.type === 'PFA' ? 'bg-ink' :
                                        offer.type === 'PFE' ? 'bg-ink' :
                                            offer.type === 'Intership' ? 'bg-success-600' :
                                                'bg-warning-600'
                                )}
                            />
                            <div className="p-5">
                                <div className="flex items-center justify-between mb-2">
                                    <span className={cn('px-2.5 py-1 rounded-lg text-xs font-semibold border', typeColors[offer.type] || 'bg-gray-100 text-gray-700 border-gray-200')}>
                                        {typeLabel(offer.type)}
                                    </span>
                                    <span className="text-xs text-gray-400 flex items-center gap-1">
                                        <Calendar className="w-3 h-3" />
                                        {formatDate(offer.createdAt)}
                                    </span>
                                </div>
                                <h3 className="text-lg font-semibold text-gray-900 mb-1 group-hover:text-primary-600 transition-colors line-clamp-2">
                                    {offer.title}
                                </h3>
                                <p className="text-sm text-gray-600 line-clamp-2 mb-3">{offer.content}</p>
                                <div className="flex items-center gap-2 text-sm text-gray-500">
                                    <Building2 className="w-4 h-4 text-gray-400" />
                                    <span className="truncate">{companies.find((c) => c.id === offer.companyId)?.name ?? t('home.unknownCompany')}</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                    <button
                        onClick={() => performSearch(currentPage - 1)}
                        disabled={currentPage === 0}
                        className="px-4 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-40 transition-colors"
                    >
                        {t('search.previous')}
                    </button>
                    <span className="text-sm text-gray-600 px-4">
                        {t('common.page', { current: currentPage + 1, total: totalPages })}
                    </span>
                    <button
                        onClick={() => performSearch(currentPage + 1)}
                        disabled={currentPage >= totalPages - 1}
                        className="px-4 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-40 transition-colors"
                    >
                        {t('search.next')}
                    </button>
                </div>
            )}

            {saving && (
                <SaveSearchDialog
                    suggestedName={(query || selectedTypes.map(typeLabel).join(', ')).slice(0, 80)}
                    onClose={() => setSaving(false)}
                    onSave={handleSave}
                />
            )}
        </div>
    );
}
