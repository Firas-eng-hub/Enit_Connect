import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePrograms, useProgramPage, type Program, type PublishedPageSummary } from '@/entities/program';
import { EditProgramsLink, ProgramArticle, ProgramBanner, programPath } from '@/features/programs';
import { cn } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';
import { Select } from '@/shared/ui/Select';

function TopicNav({ program, activeId }: { program: Program; activeId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <>
      <div className="lg:hidden">
        <Select
          id="program-topic"
          label={t('programs.topics')}
          value={activeId}
          options={program.pages.map((page) => ({ value: page.id, label: page.title }))}
          onChange={(event) => navigate(programPath(program.id, event.target.value))}
        />
      </div>
      <nav aria-label={t('programs.topics')} className="hidden lg:block">
        <ul className="space-y-0.5">
          {program.pages.map((page) => (
            <li key={page.id}>
              <Link
                to={programPath(program.id, page.id)}
                aria-current={page.id === activeId ? 'page' : undefined}
                className={cn(
                  'block break-words rounded-md px-3 py-2 text-sm font-medium',
                  page.id === activeId ? 'bg-primary-100 text-ink' : 'text-body hover:bg-surface hover:text-ink'
                )}
              >
                <bdi>{page.title}</bdi>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

interface NeighbourProps {
  program: Program;
  page?: PublishedPageSummary;
  direction: 'previous' | 'next';
}

function Neighbour({ program, page, direction }: NeighbourProps) {
  const { t } = useTranslation();
  if (!page) return <span />;
  const Icon = direction === 'next' ? ArrowRight : ArrowLeft;
  return (
    <Link
      to={programPath(program.id, page.id)}
      aria-label={t(direction === 'next' ? 'programs.nextTopic' : 'programs.previousTopic', { title: page.title })}
      className={cn(
        'flex min-w-0 items-center gap-2 text-sm font-medium text-ink hover:underline',
        direction === 'next' && 'flex-row-reverse justify-self-end text-end'
      )}
    >
      <Icon className="h-4 w-4 flex-shrink-0 text-neutral-500 rtl:-scale-x-100" aria-hidden="true" />
      <span className="min-w-0 break-words" dir="auto">
        {page.title}
      </span>
    </Link>
  );
}

function Topic({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useProgramPage(id);
  return (
    <PageState loading={isPending} error={isError ? t('programs.loadFailed') : null} onRetry={refetch}>
      {data && <ProgramArticle title={data.title} content={data.content} publishedAt={data.publishedAt} />}
    </PageState>
  );
}

/** One program: its topics on the side, the chosen one to read. Opens on the first topic. */
export function ProgramPage() {
  const { t } = useTranslation();
  const { programId, pageId } = useParams();
  const { data = [], isPending, isError, refetch } = usePrograms();
  const program = data.find((entry) => entry.id === programId);
  const index = program && pageId ? program.pages.findIndex((page) => page.id === pageId) : 0;
  const page = program?.pages[index];

  return (
    <div>
      <PageHeader
        title={program?.name ?? t('programs.title')}
        description={program?.summary ?? undefined}
        backButton
        backTo="/user/programs"
        actions={<EditProgramsLink pageId={page?.id} />}
        className={cn(program && page && 'mb-0 border-b-0')}
      />
      <PageState
        loading={isPending}
        error={isError ? t('programs.loadFailed') : null}
        onRetry={refetch}
        isEmpty={!program || !page}
        empty={
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState title={t('programs.missing')} description={t('programs.missingHint')} />
          </div>
        }
      >
        {program && page && (
          <>
            <ProgramBanner program={program} slim className="mb-6 overflow-hidden rounded-lg" />
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="lg:sticky lg:top-[calc(var(--topbar-height)+1.5rem)]">
                <TopicNav program={program} activeId={page.id} />
              </div>
              <div className="space-y-5">
                <Topic id={page.id} />
                {program.pages.length > 1 && (
                  <div className="grid grid-cols-2 gap-6">
                    <Neighbour program={program} page={program.pages[index - 1]} direction="previous" />
                    <Neighbour program={program} page={program.pages[index + 1]} direction="next" />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </PageState>
    </div>
  );
}
