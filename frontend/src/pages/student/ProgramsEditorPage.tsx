import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useDraftPrograms } from '@/entities/program';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { PageEditor, ProgramTree } from '@/features/program-editor';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

function Workspace() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const pageId = params.get('page');
  const { data = [], isPending, isError, refetch } = useDraftPrograms();

  return (
    <div>
      <PageHeader
        title={t('programEditor.title')}
        description={t('programEditor.subtitle')}
        actions={
          <Link
            to="/user/programs"
            className="inline-flex h-9 items-center rounded-md border border-neutral-300 bg-surface px-4 text-sm font-medium text-ink hover:border-neutral-400 hover:bg-canvas"
          >
            {t('programEditor.studentView')}
          </Link>
        }
      />
      <PageState loading={isPending} error={isError ? t('programs.loadFailed') : null} onRetry={refetch}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <div className={cn(pageId && 'hidden lg:block')}>
            <ProgramTree programs={data} activePageId={pageId} />
          </div>
          {pageId ? (
            <div className="min-w-0">
              <Button
                size="sm"
                variant="ghost"
                className="-ms-2 mb-3 lg:hidden"
                leftIcon={<ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />}
                onClick={() => setParams({})}
              >
                {t('programEditor.allTopics')}
              </Button>
              <PageEditor key={pageId} pageId={pageId} />
            </div>
          ) : (
            <div className="hidden rounded-lg border border-dashed border-neutral-300 px-8 py-16 text-center lg:block">
              <p className="font-medium text-ink">{t('programEditor.choose')}</p>
              <p className="mx-auto mt-1 max-w-md text-sm">{t('programEditor.chooseHint')}</p>
            </div>
          )}
        </div>
      </PageState>
    </div>
  );
}

/** Where the programs editor writes. The API enforces this too; here it only avoids an empty screen. */
export function ProgramsEditorPage() {
  const { user } = useAuth();
  return user?.canEditPrograms ? <Workspace /> : <Navigate to="/user/programs" replace />;
}
