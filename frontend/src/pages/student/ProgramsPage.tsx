import { useTranslation } from 'react-i18next';
import { usePrograms } from '@/entities/program';
import { EditProgramsLink, ProgramCard } from '@/features/programs';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

/** Internship and scholarship programs abroad, with the topics written about each. */
export function ProgramsPage() {
  const { t } = useTranslation();
  const { data = [], isPending, isError, refetch } = usePrograms();
  return (
    <div>
      <PageHeader title={t('programs.title')} description={t('programs.subtitle')} actions={<EditProgramsLink />} />
      <PageState
        loading={isPending}
        error={isError ? t('programs.loadFailed') : null}
        onRetry={refetch}
        isEmpty={data.length === 0}
        empty={
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState title={t('programs.none')} description={t('programs.noneHint')} />
          </div>
        }
      >
        <div className="grid items-start gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((program) => (
            <ProgramCard key={program.id} program={program} />
          ))}
        </div>
      </PageState>
    </div>
  );
}
