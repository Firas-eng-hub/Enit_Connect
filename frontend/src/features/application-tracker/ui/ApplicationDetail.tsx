import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import {
  apiErrorCode,
  applicationApi,
  isClosed,
  needsNewTimes,
  openInterview,
  upcomingInterview,
  useMyApplicationChange,
  type StudentApplication,
} from '@/entities/application';
import { useOfferTypeLabel } from '@/features/offers/lib/useOfferTypeLabel';
import { formatLongDay, formatTime } from '@/shared/lib/dates';
import { formatDate, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { useToastHelpers } from '@/shared/ui/Toast';
import { companyName } from '../model/summary';
import { ApplicationFiles } from './ApplicationFiles';
import { CompanyMark } from './CompanyMark';
import { InterviewPass } from './InterviewPass';
import { Journal } from './Journal';
import { SlotPicker } from './SlotPicker';
import { UserText } from '@/shared/ui/UserText';

interface ApplicationDetailProps {
  application: StudentApplication;
  now: number;
  onBack: () => void;
}

export function ApplicationDetail({ application, now, onBack }: ApplicationDetailProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const typeLabel = useOfferTypeLabel();
  const confirmSlot = useMyApplicationChange(({ id, slot }: { id: string; slot: string }) =>
    applicationApi.confirmInterview(id, slot)
  );
  const decline = useMyApplicationChange(({ id, message }: { id: string; message: string }) =>
    applicationApi.declineInterview(id, message)
  );
  const withdraw = useMyApplicationChange((id: string) => applicationApi.withdraw(id));

  const { offer, status } = application;
  const company = companyName(application, t('applications.theCompany'));
  const closed = isClosed(status);
  const interview = closed ? null : openInterview(application);
  const agreed = upcomingInterview(application, now);
  // The note of the open interview is already on screen with the times.
  const events = application.events.map((event) =>
    event.type === 'interview_proposed' && interview?.note && event.message === interview.note
      ? { ...event, message: null }
      : event
  );

  const showError = (err: unknown) => {
    const code = apiErrorCode(err);
    toast.error(
      code
        ? t(`applications.errors.${code}`, { defaultValue: t('applications.errors.failed') })
        : getApiErrorMessage(err, t('applications.errors.failed'))
    );
  };

  const onConfirmSlot = (slot: string) =>
    interview &&
    confirmSlot.mutate(
      { id: interview.id, slot },
      {
        onSuccess: () =>
          toast.success(t('applications.slots.confirmed', { day: formatLongDay(slot), time: formatTime(slot) })),
        onError: showError,
      }
    );

  const onDecline = (message: string) =>
    interview &&
    decline.mutate(
      { id: interview.id, message },
      { onSuccess: () => toast.success(t('applications.slots.asked', { company })), onError: showError }
    );

  const onWithdraw = async () => {
    const sure = await confirm({
      title: t('applications.withdraw.title'),
      description: t('applications.withdraw.body', { company }),
      confirmLabel: t('applications.withdraw.action'),
      cancelLabel: t('applications.withdraw.keep'),
    });
    if (!sure) return;
    withdraw.mutate(application.id, {
      onSuccess: () => toast.success(t('applications.withdraw.done')),
      onError: showError,
    });
  };

  const nextKey = needsNewTimes(application)
    ? 'newTimes'
    : status === 'interview' && interview?.status === 'proposed'
      ? 'chooseTime'
      : status === 'interview' && agreed
        ? 'interviewAgreed'
        : status;

  return (
    <article aria-labelledby="application-title" className="rounded-lg border border-line bg-surface">
      <div className="px-5 pt-4 lg:hidden">
        <Button variant="ghost" size="sm" className="-ms-3" onClick={onBack} leftIcon={<ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />}>
          {t('applications.backToList')}
        </Button>
      </div>

      <header className="flex items-start gap-4 p-5 sm:p-6">
        <CompanyMark name={company} logo={application.company?.logo} className="h-12 w-12" />
        <div className="min-w-0 flex-1">
          <h2 id="application-title" className="text-xl md:text-xl">{offer.title}</h2>
          <p className="mt-0.5 text-body">
            {company}
            {application.company?.city ? `, ${application.company.city}` : ''}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('applications.appliedOn', { type: typeLabel(offer.type), date: formatDate(application.appliedAt) })}
          </p>
        </div>
      </header>

      <div className="space-y-7 border-t border-line p-5 sm:p-6">
        <section aria-label={t('applications.now')}>
          <p className="text-2xl font-semibold text-ink">{t(`applications.stages.${status}`)}</p>
          <p className="mt-1 max-w-prose text-body">{t(`applications.next.${nextKey}`, { company })}</p>
          {application.mentorsAtCompany > 0 && !closed && (
            <p className="mt-2 text-sm">
              <Link
                to={`/user/mentoring?company=${encodeURIComponent(company)}`}
                className="font-medium text-ink underline decoration-gold decoration-2 underline-offset-4 hover:text-primary-700"
              >
                {t('applications.askAlum', { count: application.mentorsAtCompany, company })}
              </Link>
            </p>
          )}
        </section>

        {interview?.status === 'proposed' && (
          <SlotPicker
            key={interview.id}
            interview={interview}
            company={company}
            now={now}
            isSaving={confirmSlot.isPending || decline.isPending}
            onConfirm={onConfirmSlot}
            onDecline={onDecline}
          />
        )}
        {agreed?.chosenSlot && (
          <InterviewPass
            interview={{ ...agreed, chosenSlot: agreed.chosenSlot }}
            company={company}
            now={now}
            isSaving={decline.isPending}
            onDecline={onDecline}
          />
        )}

        <section aria-labelledby="journal-title">
          <h3 id="journal-title" className="mb-4 text-lg">{t('applications.journal.title')}</h3>
          <Journal
            events={events}
            now={now}
            awaitingNews={!closed && status !== 'accepted' && !interview}
            viewer="student"
            names={{ company, student: '' }}
          />
        </section>

        <ApplicationFiles application={application} />

        {application.body && (
          <details className="group border-t border-line pt-4">
            <summary className="flex items-center justify-between rounded font-medium text-ink">
              {t('applications.yourMessage')}
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <UserText as="p" className="mt-3 max-w-prose whitespace-pre-line break-words text-body">{application.body}</UserText>
          </details>
        )}

        {!closed && (
          <div className="border-t border-line pt-4">
            <Button variant="ghost" size="sm" className="-ms-3 text-danger-600 hover:bg-danger-50 hover:text-danger-700" onClick={onWithdraw} isLoading={withdraw.isPending}>
              {t('applications.withdraw.action')}
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}
