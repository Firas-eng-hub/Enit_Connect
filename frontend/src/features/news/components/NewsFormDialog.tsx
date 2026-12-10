import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Image, Newspaper, Trash2 } from 'lucide-react';
import httpClient from '@/shared/api/httpClient';
import type { News } from '@/entities/news/types';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Dialog } from '@/shared/ui/Dialog';

const buildNewsSchema = (t: TFunction) =>
  z.object({
    title: z.string().min(1, t('pagesMisc.v.title')),
    content: z.string().min(1, t('pagesMisc.v.content')),
    date: z.string().min(1, t('pagesMisc.v.date')),
    status: z.enum(['draft', 'published']),
    audience: z.array(z.enum(['student', 'company', 'visitor'])).min(1, t('pagesMisc.v.audience')),
    category: z.string().optional(),
    tags: z.string().optional(),
  });

type NewsFormData = z.infer<ReturnType<typeof buildNewsSchema>>;

/** Same URL normalisation as NewsCard: absolute URLs become same-origin paths. */
function resolveNewsImage(item: News | null): string | null {
  const imageSource = item?.picture || item?.image || '';
  if (!imageSource) return null;
  if (imageSource.startsWith('http')) {
    try {
      return new URL(imageSource).pathname;
    } catch {
      return imageSource;
    }
  }
  return imageSource.startsWith('/') ? imageSource : `/${imageSource}`;
}

function toFormValues(item: News | null): NewsFormData {
  if (!item) {
    return {
      title: '',
      content: '',
      date: new Date().toISOString().slice(0, 10),
      status: 'published',
      audience: ['student', 'company', 'visitor'],
      category: '',
      tags: '',
    };
  }
  return {
    title: item.title,
    content: item.content,
    date: (item.date || item.createdAt || new Date().toISOString()).slice(0, 10),
    status: (item.status || 'published') as 'draft' | 'published',
    audience: (item.audience || ['student', 'company', 'visitor']) as ('student' | 'company' | 'visitor')[],
    category: item.category || '',
    tags: (item.tags || []).join(', '),
  };
}

export interface NewsFormDialogProps {
  open: boolean;
  /** The article being edited, or null to create a new one. */
  news: News | null;
  onClose: () => void;
  /** Called after a successful create/update; the dialog does not close itself. */
  onSaved: () => void;
}

export function NewsFormDialog({ open, news, onClose, onSaved }: NewsFormDialogProps) {
  const { t } = useTranslation();
  const newsSchema = useMemo(() => buildNewsSchema(t), [t]);
  const [submitting, setSubmitting] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageRemoved, setImageRemoved] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NewsFormData>({
    resolver: zodResolver(newsSchema),
    defaultValues: toFormValues(null),
  });

  // Reset the form each time the dialog opens, for the article being edited (or a blank one).
  useEffect(() => {
    if (!open) return;
    reset(toFormValues(news));
    setImagePreview(resolveNewsImage(news));
    setSelectedImage(null);
    setImageRemoved(false);
    setFormError(null);
  }, [open, news, reset]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onload = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
      setImageRemoved(false);
    }
  };

  const onSubmit = async (data: NewsFormData) => {
    setSubmitting(true);
    setFormError(null);
    try {
      // For simplicity, just sending JSON data
      // In a full implementation, you'd use FormData for image upload
      const tags = data.tags
        ? data.tags
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean)
        : [];
      let pictureValue = news?.picture || news?.image || '';

      if (selectedImage) {
        const extension = selectedImage.name.split('.').pop() || 'png';
        const formData = new FormData();
        formData.append('file', selectedImage);
        const uploadResponse = await httpClient.post(`/api/admin/newsdoc?type=${extension}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        pictureValue = uploadResponse.data?.link || pictureValue;
      } else if (imageRemoved) {
        pictureValue = '';
      }

      const payload = {
        title: data.title,
        content: data.content,
        date: new Date(data.date).toISOString(),
        status: data.status,
        audience: data.audience,
        category: data.category,
        tags,
        picture: pictureValue || undefined,
      };

      if (news) {
        await httpClient.patch(`/api/admin/news/${news._id}`, payload);
      } else {
        await httpClient.post('/api/admin/news', payload);
      }
      onSaved();
    } catch (err) {
      console.error('Failed to create news:', err);
      setFormError(getApiErrorMessage(err, t('pagesMisc.newsFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={news ? t('home.editNews') : t('home.createNews')}
      description={t('home.shareUpdates')}
      size="full"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 pb-6">
          {formError && (
            <Alert variant="danger">{formError}</Alert>
          )}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.titleField')} *</label>
            <input {...register('title')} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors" placeholder={t('home.titlePh')} />
            {errors.title && <p className="mt-2 text-sm text-red-600 flex items-center gap-1">⚠️ {errors.title.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.contentField')} *</label>
            <textarea {...register('content')} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors resize-none" rows={6} placeholder={t('home.contentPh')} />
            {errors.content && <p className="mt-2 text-sm text-red-600 flex items-center gap-1">⚠️ {errors.content.message}</p>}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.dateField')} *</label>
              <input
                type="date"
                {...register('date')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
              />
              {errors.date && <p className="mt-2 text-sm text-red-600 flex items-center gap-1">⚠️ {errors.date.message}</p>}
            </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.statusField')} *</label>
            <select
              {...register('status')}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors bg-white"
            >
              <option value="published">{t('common.published')}</option>
              <option value="draft">{t('common.draft')}</option>
            </select>
            {errors.status && <p className="mt-2 text-sm text-red-600 flex items-center gap-1">⚠️ {errors.status.message}</p>}
            <p className="mt-2 text-xs text-gray-500">{t('home.draftsNote')}</p>
          </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.visibleTo')} *</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(['student', 'company', 'visitor'] as const).map((audience) => (
                <label key={audience} className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    value={audience}
                    {...register('audience')}
                    className="h-4 w-4 text-primary-600 border-gray-300 rounded"
                  />
                  {audience.charAt(0).toUpperCase() + audience.slice(1)}
                </label>
              ))}
            </div>
            {errors.audience && <p className="mt-2 text-sm text-red-600 flex items-center gap-1">⚠️ {errors.audience.message}</p>}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.categoryOptional')}</label>
              <input
                {...register('category')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                placeholder={t('pagesMisc.categoryPh')}
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.tagsOptional')}</label>
              <input
                {...register('tags')}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-colors"
                placeholder="internship, hackathon, alumni"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">{t('home.imageOptional')}</label>
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 hover:border-primary-400 transition-colors">
              {imagePreview ? (
                <div className="relative">
                  <img src={imagePreview} alt={t('pagesMisc.preview')} className="w-full h-48 object-cover rounded-lg" />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImage(null);
                      setImagePreview(null);
                      setImageRemoved(true);
                    }}
                    aria-label={t('home.removeImage')}
                  className="absolute top-2 end-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                  >
                    <Trash2 className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center cursor-pointer">
                  <div className="bg-primary-50 w-16 h-16 rounded-xl flex items-center justify-center mb-3">
                    <Image className="w-8 h-8 text-primary-600" />
                  </div>
                  <span className="text-sm font-medium text-gray-700 mb-1">{t('home.clickToUpload')}</span>
                  <span className="text-xs text-gray-500">{t('home.imageFormats')}</span>
                  <input type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
                </label>
              )}
            </div>
          </div>

          <div className="flex gap-4 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors font-semibold"
            >
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={submitting} className="bg-ink flex-1 px-4 py-2 text-white rounded-md transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:bg-primary-800 text-sm">
              {submitting ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border border-white border-t-transparent" />
                  {t('home.publishing')}
                </>
              ) : (
                <>
                  <Newspaper className="w-5 h-5" />
                  {news ? t('common.saveChanges') : t('home.publishNews')}
                </>
              )}
            </button>
          </div>
      </form>
    </Dialog>
  );
}
