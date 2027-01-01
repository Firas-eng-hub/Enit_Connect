import { useTranslation } from 'react-i18next';
import { useResources } from '@/entities/document';
import { FileActions, FileLabel } from '@/features/file-preview';
import { formatDate } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';
import { UserText } from '@/shared/ui/UserText';
import { SearchableList } from './SearchableList';

/** The files ENIT published for students or for companies. Read only. */
export function ResourceLibrary({ role }: { role: 'student' | 'company' }) {
  const { t } = useTranslation();
  const { data = [], isPending, isError, refetch } = useResources(role);
  return (
    <div>
      <PageHeader title={t('resources.title')} description={t(`resources.subtitle.${role}`)} />
      <PageState
        loading={isPending}
        error={isError ? t('resources.loadFailed') : null}
        onRetry={refetch}
        isEmpty={data.length === 0}
        empty={
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState title={t('resources.empty')} description={t('resources.emptyBody')} />
          </div>
        }
      >
        <SearchableList items={data}>
          {(resource) => (
            <li key={resource.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
              <FileLabel file={resource} detail={formatDate(resource.createdAt)}>
                {resource.description && (
                  <UserText as="p" className="mt-1 max-w-prose whitespace-pre-line break-words text-body">{resource.description}</UserText>
                )}
              </FileLabel>
              <div className="flex flex-wrap items-center gap-2">
                <FileActions file={resource} />
              </div>
            </li>
          )}
        </SearchableList>
      </PageState>
    </div>
  );
}
