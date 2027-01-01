import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import { useAdminResources } from '@/entities/document';
import { AdminResourceRow, PublishDialog, SearchableList } from '@/features/resources';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

export function ResourcesPage() {
  const { t } = useTranslation();
  const [publishing, setPublishing] = useState(false);
  const { data = [], isPending, isError, refetch } = useAdminResources();
  return (
    <div>
      <PageHeader
        title={t('resources.title')}
        description={t('resources.subtitle.admin')}
        actions={
          <Button onClick={() => setPublishing(true)} leftIcon={<Upload className="h-4 w-4" />}>{t('resources.publish')}</Button>
        }
      />
      <PageState
        loading={isPending}
        error={isError ? t('resources.loadFailed') : null}
        onRetry={refetch}
        isEmpty={data.length === 0}
        empty={
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState title={t('resources.empty')} description={t('resources.emptyAdmin')} />
          </div>
        }
      >
        <SearchableList items={data}>{(resource) => <AdminResourceRow key={resource.id} resource={resource} />}</SearchableList>
      </PageState>
      {publishing && <PublishDialog onClose={() => setPublishing(false)} />}
    </div>
  );
}
