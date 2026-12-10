import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Plus, Newspaper, Trash2, Calendar, Filter, Search, Users, Pencil, MessageSquare } from 'lucide-react';
import httpClient from '@/shared/api/httpClient';
import type { News } from '@/entities/news/types';
import { formatDate, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { ErrorState } from '@/shared/ui/PageState';
import { ConfirmDialog } from '@/shared/ui/Dialog';
import { useToastHelpers } from '@/shared/ui/Toast';
import { NewsFormDialog } from '@/features/news/components/NewsFormDialog';
import { Skeleton, SkeletonCard } from '@/shared/ui/Skeleton';

type MessagePreview = {
  id: string;
  _id?: string;
  name: string;
  email: string;
  message: string;
  date?: string;
  read?: boolean;
  archived?: boolean;
};

export function HomePage() {
  const { t } = useTranslation();
  const [news, setNews] = useState<News[]>([]);
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [recentUnread, setRecentUnread] = useState<MessagePreview[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);
  const toast = useToastHelpers();
  const [editingNews, setEditingNews] = useState<News | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pageSize, setPageSize] = useState(6);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchNews = useCallback(async () => {
    setNewsError(null);
    try {
      const response = await httpClient.get('/api/admin/news');
      setNews(response.data);
    } catch (err) {
      console.error('Failed to fetch news:', err);
      setNewsError(getApiErrorMessage(err, t('common.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const fetchMessages = useCallback(async () => {
    setMessagesLoading(true);
    setMessagesError(null);
    try {
      const response = await httpClient.get('/api/admin/message');
      const unread = (response.data as MessagePreview[])
        .filter((msg) => !msg.read && !msg.archived)
        .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
        .slice(0, 3);
      setRecentUnread(unread);
    } catch (err) {
      console.error('Failed to fetch messages:', err);
      setMessagesError(getApiErrorMessage(err, t('pagesMisc.messagesFailed')));
    } finally {
      setMessagesLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchNews();
    fetchMessages();
  }, [fetchNews, fetchMessages]);



  const handleDelete = async (newsId: string) => {
    setDeleting(true);
    try {
      await httpClient.delete(`/api/admin/news/${newsId}`);
      setNews((prev) => prev.filter((n) => n._id !== newsId));
    } catch (err) {
      console.error('Failed to delete news:', err);
      toast.error(getApiErrorMessage(err, t('pagesMisc.newsDeleteFailed')));
    } finally {
      setDeleting(false);
      setPendingDeleteId(null);
    }
  };

  const openForm = (item: News | null) => {
    setEditingNews(item);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingNews(null);
  };

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-8 w-1/3" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  const normalizedNews = news.map((item) => ({
    ...item,
    date: item.date || item.createdAt || '',
    status: item.status || 'published',
    audience: item.audience || ['student', 'company', 'visitor'],
  }));

  const filteredNews = normalizedNews
    .filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const haystack = `${item.title} ${item.content}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      if (dateFrom) {
        const fromDate = new Date(dateFrom);
        if (!item.date || new Date(item.date) < fromDate) return false;
      }
      if (dateTo) {
        const toDate = new Date(dateTo);
        toDate.setHours(23, 59, 59, 999);
        if (!item.date || new Date(item.date) > toDate) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

  const totalPages = Math.max(1, Math.ceil(filteredNews.length / pageSize));
  const currentPageSafe = Math.min(currentPage, totalPages);
  const startIndex = (currentPageSafe - 1) * pageSize;
  const paginatedNews = filteredNews.slice(startIndex, startIndex + pageSize);

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div className="flex-1 mb-6 pb-5 border-b border-line">
          <h1 className="text-2xl font-semibold text-ink">{t('home.newsManagement')}</h1>
          <p className="text-muted-foreground mt-1">{t('home.createAndManageNews')}</p>
        </div>
        <button
          onClick={() => openForm(null)}
          className="bg-ink px-4 py-2 text-white rounded-md transition-colors font-medium flex items-center gap-2 shrink-0 hover:bg-primary-800 text-sm"
        >
          <Plus className="w-4 h-4" />
          {t('home.createNews')}
        </button>
      </div>

      <NewsFormDialog
        open={showForm}
        news={editingNews}
        onClose={closeForm}
        onSaved={() => {
          closeForm();
          fetchNews();
        }}
      />

      <ConfirmDialog
        open={pendingDeleteId !== null}
        onClose={() => { if (!deleting) setPendingDeleteId(null); }}
        onConfirm={() => { if (pendingDeleteId) void handleDelete(pendingDeleteId); }}
        title={t('home.confirmDeleteNews')}
        confirmLabel={t('common.delete')}
        isLoading={deleting}
      />

      {/* News list */}
      {newsError ? (
        <ErrorState message={newsError} onRetry={fetchNews} />
      ) : news.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center">
          
          <div className="relative text-center">
            <div className="bg-primary-50 inline-flex items-center justify-center w-10 h-10 rounded-3xl mb-3 text-primary-700">
              <Newspaper className="w-5 h-5 text-primary-700" />
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-3">{t('home.noNewsPosted')}</h3>
            <p className="text-sm text-muted-foreground mb-8 max-w-md mx-auto">{t('home.noNewsPostedDesc')}</p>
            <button onClick={() => openForm(null)} className="bg-ink inline-flex items-center gap-2 px-4 py-2 text-white rounded-md transition-colors font-medium text-sm hover:bg-primary-800">
              <Plus className="w-4 h-4" />
              {t('home.createFirstNews')}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
            <div className="flex flex-col lg:flex-row gap-4 lg:items-end">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">{t('common.search')}</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full pl-9 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                    placeholder={t('home.searchByTitleContent')}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full lg:w-auto">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.statusLabel')}</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as typeof statusFilter);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors bg-white"
                  >
                    <option value="all">{t('common.all')}</option>
                    <option value="published">{t('common.published')}</option>
                    <option value="draft">{t('common.draft')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.fromLabel')}</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.toLabel')}</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                  />
                </div>
              </div>
              <div className="min-w-[140px]">
                <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.pageSizeLabel')}</label>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors bg-white"
                >
                  {[6, 12, 24].map((size) => (
                    <option key={size} value={size}>{t('common.perPage', { n: size })}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-sm text-gray-600">
              <Filter className="w-4 h-4 text-gray-400" />
              Showing {filteredNews.length} {filteredNews.length === 1 ? t('home.showing', { count: filteredNews.length }) : t('home.showing_plural', { count: filteredNews.length })}
            </div>
          </div>

          {paginatedNews.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 lg:p-10 text-center text-gray-600">
              {t('home.noNewsMatched')}
            </div>
          ) : (
            paginatedNews.map((item) => {
            const imageSource = item.picture || item.image || '';
            
            // Build image URL - same logic as NewsCard
            let imageUrl: string | null = null;
            if (imageSource) {
              if (imageSource.startsWith('http')) {
                try {
                  const url = new URL(imageSource);
                  imageUrl = url.pathname;
                } catch {
                  imageUrl = imageSource;
                }
              } else {
                imageUrl = imageSource.startsWith('/') ? imageSource : `/${imageSource}`;
              }
            }
            
            return (
            <div key={item._id} className="group bg-white rounded-2xl border border-gray-200 hover:border-primary-400 transition-colors overflow-hidden">
              <div className="bg-ink h-1.5" />
              <div className="p-8">
                <div className="flex items-start gap-6">
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt={item.title}
                      className="w-32 h-32 rounded-xl object-cover flex-shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-2xl font-semibold text-gray-900 mb-2 group-hover:text-primary-600 transition-colors">{item.title}</h3>
                    <p className="text-gray-600 line-clamp-3 mb-4 leading-relaxed">{item.content}</p>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                      <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 rounded-lg border border-gray-200">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <span className="font-medium">{item.date ? formatDate(item.date) : 'N/A'}</span>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold ${
                        item.status === 'draft' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {item.status === 'draft' ? t('common.draft') : t('common.published')}
                      </span>
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                        <Users className="w-3.5 h-3.5" />
                        {(item.audience || []).length} {t('home.audience')}
                      </span>
                      {item.category && (
                        <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-purple-50 text-purple-700 text-xs font-semibold">
                          {item.category}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => openForm(item)}
                    className="p-3 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors border border-transparent hover:border-primary-200"
                    aria-label={t('pagesMisc.editNews')}
                  >
                    <Pencil className="w-6 h-6" />
                  </button>
                  <button
                    onClick={() => setPendingDeleteId(item._id)}
                    className="p-3 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors border border-transparent hover:border-red-200"
                    aria-label={t('pagesMisc.deleteNews')}
                  >
                    <Trash2 className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </div>
          );
        })
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-sm text-gray-600">
              Page {currentPageSafe} of {totalPages}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPageSafe === 1}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                {t('common.previous')}
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPageSafe === totalPages}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
              >
                {t('common.next')}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-12 bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center">
              <MessageSquare className="w-6 h-6 text-primary-600" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold text-gray-900">{t('home.messagesCenter')}</h2>
              <p className="mt-2 text-gray-600">{t('home.messagesCenterDesc')}</p>
            </div>
          </div>
          <Link to="/admin/messages">
            <Button variant="outline" size="sm">{t('common.openInbox')}</Button>
          </Link>
        </div>

        <div className="mt-6">
          {messagesLoading ? (
            <div className="flex items-center gap-3 text-gray-500">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600" />
              {t('home.loadingMessages')}
            </div>
          ) : messagesError ? (
            <ErrorState message={messagesError} onRetry={fetchMessages} />
          ) : recentUnread.length === 0 ? (
            <div className="text-sm text-gray-500">{t('home.noUnread')}</div>
          ) : (
            <div className="grid gap-3">
              {recentUnread.map((msg) => (
                <div key={msg.id || msg._id} className="rounded-xl border border-gray-200 p-4 bg-gray-50">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                    <span className="font-semibold text-gray-900">{msg.name}</span>
                    <span>•</span>
                    <span>{msg.email}</span>
                    <span>•</span>
                    <span>{msg.date ? formatDate(msg.date) : 'N/A'}</span>
                  </div>
                  <p className="mt-2 text-gray-700 line-clamp-2">{msg.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
