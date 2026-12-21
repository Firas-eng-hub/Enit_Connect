import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMyApplications } from '@/entities/application';
import { ApplicationDetail, ApplicationList, TrackerBoard, groupApplications } from '@/features/application-tracker';
import { cn } from '@/shared/lib/utils';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

/** My applications: the board, what needs an answer, and one application in full (?a=<id>). */
export function ApplicationsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { data: applications = [], isPending, isError, refetch } = useMyApplications();
  const [now] = useState(() => Date.now());
  const detailRef = useRef<HTMLDivElement>(null);

  const requested = applications.find((entry) => entry.id === params.get('a')) ?? null;
  // On wide screens the panel is never empty: it opens on what matters most.
  const active = requested ?? groupApplications(applications)[0]?.applications[0] ?? null;

  const select = (id: string | null) => {
    setParams(id ? { a: id } : {}, { replace: !!params.get('a') });
    if (!id) return;
    // Bring the panel into view when the choice was made on the board above it.
    requestAnimationFrame(() => {
      const top = detailRef.current?.getBoundingClientRect().top ?? 0;
      if (top > window.innerHeight * 0.6) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div>
      <PageHeader title={t('applications.title')} description={t('applications.subtitle')} />
      <PageState
        loading={isPending}
        error={isError ? t('applications.loadFailed') : null}
        onRetry={refetch}
        skeleton={
          <div className="space-y-6">
            <div className="h-[26rem] rounded-lg bg-primary-950" />
            <div className="h-64 rounded-lg border border-line bg-surface" />
          </div>
        }
      >
        <TrackerBoard applications={applications} now={now} activeId={active?.id ?? null} onSelect={select} />
        {active && (
          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className={cn(requested && 'hidden lg:block')}>
              <ApplicationList applications={applications} now={now} activeId={active.id} onSelect={select} />
            </div>
            <div ref={detailRef} className={cn('scroll-mt-20', !requested && 'hidden lg:block')}>
              <ApplicationDetail key={active.id} application={active} now={now} onBack={() => select(null)} />
            </div>
          </div>
        )}
      </PageState>
    </div>
  );
}
