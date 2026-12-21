import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { applicationApi, useOfferPipeline, usePipelineChange } from '@/entities/application';
import {
  ApplicantDetail,
  ApplicantList,
  StageRail,
  countByStage,
  railStage,
  sortForCompany,
  type RailStage,
} from '@/features/application-pipeline';
import { useOfferTypeLabel } from '@/features/offers/lib/useOfferTypeLabel';
import { cn, formatDate } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ErrorState } from '@/shared/ui/PageState';
import { SkeletonList } from '@/shared/ui/Skeleton';

/** Applicants for one offer: where each one stands, and one applicant in full (?a=<id>). */
export function CandidaciesPage() {
  const { t } = useTranslation();
  const typeLabel = useOfferTypeLabel();
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const { data, isPending, isError, refetch } = useOfferPipeline(id);
  const { mutate: markViewed } = usePipelineChange(id, applicationApi.markViewed);
  const [stage, setStage] = useState<RailStage | null>(null);
  const [now] = useState(() => Date.now());

  const applications = useMemo(() => sortForCompany(data?.applications ?? []), [data]);
  const shown = stage ? applications.filter((entry) => railStage(entry.status) === stage) : applications;
  const selected = applications.find((entry) => entry.id === params.get('a')) ?? null;
  const unopenedId = selected?.status === 'pending' ? selected.id : null;

  // Opening an application is what the applicant sees as "in review".
  useEffect(() => {
    if (unopenedId) markViewed(unopenedId);
  }, [unopenedId, markViewed]);

  const select = (applicationId: string | null) =>
    setParams(applicationId ? { a: applicationId } : {}, { replace: !!params.get('a') });

  const back = (
    <Link to="/company/candidacies" className="mb-4 inline-flex items-center gap-1.5 text-sm text-body hover:text-ink">
      <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
      {t('pipeline.allOffers')}
    </Link>
  );

  if (isPending) {
    return (
      <div aria-busy="true">
        {back}
        <SkeletonList items={5} />
      </div>
    );
  }
  if (isError) {
    return (
      <div>
        {back}
        <ErrorState message={t('pagesMisc.candidaciesFailed')} onRetry={refetch} />
      </div>
    );
  }

  return (
    <div>
      {back}
      <PageHeader
        title={data.offer.title}
        description={t('pipeline.offerLine', { type: typeLabel(data.offer.type), date: formatDate(data.offer.createdAt) })}
      />
      {applications.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState title={t('pagesMisc.noApplications')} description={t('pagesMisc.applicationsHint')} />
        </div>
      ) : (
        <>
          <div className={cn(selected && 'hidden lg:block')}>
            <StageRail counts={countByStage(applications)} total={applications.length} value={stage} onChange={setStage} />
          </div>
          <div className={cn('grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]', !selected && 'mt-6', selected && 'lg:mt-6')}>
            <div className={cn(selected && 'hidden lg:block')}>
              {shown.length ? (
                <ApplicantList applications={shown} now={now} activeId={selected?.id ?? null} onSelect={select} />
              ) : (
                <p className="rounded-lg border border-line bg-surface px-5 py-8 text-center text-body">{t('pipeline.nobodyHere')}</p>
              )}
            </div>
            {selected ? (
              <ApplicantDetail key={selected.id} offerId={id} application={selected} now={now} onBack={() => select(null)} />
            ) : (
              <div className="hidden rounded-lg border border-dashed border-neutral-300 px-8 py-16 text-center lg:block">
                <p className="font-medium text-ink">{t('pipeline.choose')}</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{t('pipeline.chooseHint')}</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
