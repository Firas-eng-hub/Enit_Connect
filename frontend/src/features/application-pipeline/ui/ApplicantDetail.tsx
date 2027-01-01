import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import {
  apiErrorCode,
  applicationApi,
  isClosed,
  needsNewTimes,
  openInterview,
  usePipelineChange,
  type CompanyApplication,
  type CompanyStatus,
  type InterviewProposal,
} from '@/entities/application';
import { ApplicationFiles, Journal } from '@/features/application-tracker';
import { resolvePictureSrc } from '@/shared/lib/media';
import { formatDate, getApiErrorMessage, joinParts } from '@/shared/lib/utils';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { useToastHelpers } from '@/shared/ui/Toast';
import { applicantName, nextStep } from '../model';
import { InterviewDialog } from './InterviewDialog';
import { InterviewPanel } from './InterviewPanel';
import { MoveDialog } from './MoveDialog';
import { UserText } from '@/shared/ui/UserText';

interface ApplicantDetailProps {
  offerId: string;
  application: CompanyApplication;
  now: number;
  onBack: () => void;
}

const MOVES: CompanyStatus[] = ['reviewing', 'shortlisted', 'interview', 'accepted'];
const LINK = 'font-medium text-ink underline decoration-neutral-300 underline-offset-4 hover:decoration-ink';

export function ApplicantDetail({ offerId, application, now, onBack }: ApplicantDetailProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [moving, setMoving] = useState<CompanyStatus | 'cancelInterview' | null>(null);
  const [inviting, setInviting] = useState(false);
  const { applicant, id, status } = application;
  const name = applicantName(applicant, t('pipeline.deletedApplicant'));
  const firstName = applicant.firstname || name;
  const interview = isClosed(status) ? null : openInterview(application);

  const move = usePipelineChange(offerId, (input: { status: CompanyStatus; message?: string }) =>
    applicationApi.changeStatus(id, input.status, input.message)
  );
  const propose = usePipelineChange(offerId, (proposal: InterviewProposal) => applicationApi.proposeInterview(id, proposal));
  const cancel = usePipelineChange(offerId, (input: { interviewId: string; message?: string }) =>
    applicationApi.cancelInterview(input.interviewId, input.message)
  );

  const showError = (err: unknown) => {
    const code = apiErrorCode(err);
    toast.error(
      code
        ? t(`pipeline.errors.${code}`, { defaultValue: t('applications.errors.failed') })
        : getApiErrorMessage(err, t('applications.errors.failed'))
    );
  };

  const onMove = (message?: string) => {
    const done = (key: string) => ({
      onSuccess: () => {
        setMoving(null);
        toast.success(t(key, { name: firstName }));
      },
      onError: (err: unknown) => {
        setMoving(null);
        showError(err);
      },
    });
    if (moving === 'cancelInterview') {
      if (interview) cancel.mutate({ interviewId: interview.id, message }, done('pipeline.move.cancelInterview.done'));
    } else if (moving) {
      move.mutate({ status: moving, message }, done(`pipeline.move.${moving}.done`));
    }
  };

  const step = nextStep(application);
  const lastRequest = [...application.events].reverse().find((event) => event.type === 'interview_declined');
  const canMove = status !== 'withdrawn' && !applicant.deleted;
  const contact = [
    applicant.email && { key: 'email', href: `mailto:${applicant.email}`, text: applicant.email },
    applicant.phone && { key: 'phone', href: `tel:${applicant.phone.replace(/[^+\d]/g, '')}`, text: applicant.phone },
    applicant.linkedin && /^https?:\/\//i.test(applicant.linkedin) && { key: 'linkedin', href: applicant.linkedin, text: 'LinkedIn' },
  ].filter((entry): entry is { key: string; href: string; text: string } => !!entry);

  return (
    <article aria-labelledby="applicant-title" className="rounded-lg border border-line bg-surface">
      <div className="px-5 pt-4 lg:hidden">
        <Button variant="ghost" size="sm" className="-ms-3" onClick={onBack} leftIcon={<ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />}>
          {t('pipeline.backToList')}
        </Button>
      </div>

      <header className="flex items-start gap-4 p-5 sm:p-6">
        <Avatar src={resolvePictureSrc(applicant.picture)} fallback={name} alt="" size="xl" />
        <div className="min-w-0 flex-1">
          <h2 id="applicant-title" className="text-xl md:text-xl">{name}</h2>
          <p className="mt-0.5 text-body">
            {joinParts([
              applicant.type && t(`pipeline.types.${applicant.type}`, { defaultValue: applicant.type }),
              applicant.class,
              applicant.promotion && t('pipeline.promotion', { year: applicant.promotion }),
              applicant.city,
            ])}
          </p>
          {contact.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {contact.map((entry) => (
                <a
                  key={entry.key}
                  href={entry.href}
                  className={LINK}
                  {...(entry.key === 'linkedin' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  <bdi dir="ltr">{entry.text}</bdi>
                </a>
              ))}
            </p>
          )}
        </div>
      </header>

      {canMove && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-6">
          {step?.kind === 'interview' && (
            <Button onClick={() => setInviting(true)}>
              {t(needsNewTimes(application) ? 'pipeline.actions.newTimes' : 'pipeline.actions.invite')}
            </Button>
          )}
          {step?.kind === 'move' && (
            <Button onClick={() => setMoving(step.status)}>
              {t(status === 'rejected' ? 'pipeline.actions.reopen' : `pipeline.actions.${step.status}`)}
            </Button>
          )}
          {!interview && step?.kind !== 'interview' && !isClosed(status) && status !== 'accepted' && (
            <Button variant="secondary" onClick={() => setInviting(true)}>{t('pipeline.actions.invite')}</Button>
          )}
          {!isClosed(status) && (
            <Button variant="ghost" className="text-danger-600 first:-ms-4 hover:bg-danger-50 hover:text-danger-700" onClick={() => setMoving('rejected')}>
              {t('pipeline.actions.reject')}
            </Button>
          )}
          <label className="ms-auto flex items-center gap-2 text-sm text-body">
            {t('pipeline.actions.stage')}
            <select
              value={status}
              onChange={(event) => setMoving(event.target.value as CompanyStatus)}
              className="h-9 rounded-md border border-neutral-400 bg-surface px-2 text-sm text-ink hover:border-neutral-500"
            >
              {!(MOVES as string[]).includes(status) && <option value={status} disabled>{t(`pipeline.stages.${status}`)}</option>}
              {MOVES.map((value) => (
                <option key={value} value={value}>{t(`pipeline.stages.${value}`)}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="space-y-7 border-t border-line p-5 sm:p-6">
        {applicant.deleted && <p className="text-body">{t('pipeline.deletedBody')}</p>}
        {status === 'withdrawn' && <p className="text-body">{t('pipeline.withdrawnBody', { name: firstName })}</p>}

        {interview && (
          <InterviewPanel
            application={application}
            interview={interview}
            name={firstName}
            now={now}
            onReplace={() => setInviting(true)}
            onCancel={() => setMoving('cancelInterview')}
          />
        )}

        <section aria-labelledby="letter-title">
          <h3 id="letter-title" className="text-lg">{t('pipeline.letter')}</h3>
          <UserText as="p" className="mt-2 max-w-prose whitespace-pre-line break-words text-body">
            {application.body || t('pipeline.noLetter')}
          </UserText>
          <p className="mt-3 text-sm text-muted-foreground">{t('pipeline.appliedOn', { date: formatDate(application.appliedAt) })}</p>
        </section>

        <ApplicationFiles application={application} />

        {applicant.aboutme && (
          <section aria-labelledby="about-title">
            <h3 id="about-title" className="text-lg">{t('pipeline.about', { name: firstName })}</h3>
            <UserText as="p" className="mt-2 max-w-prose whitespace-pre-line break-words text-body">{applicant.aboutme}</UserText>
          </section>
        )}

        <section aria-labelledby="history-title">
          <h3 id="history-title" className="text-lg">{t('pipeline.history')}</h3>
          <p className="mb-4 mt-0.5 text-sm text-muted-foreground">{t('pipeline.historyHint', { name: firstName })}</p>
          <Journal
            events={application.events}
            now={now}
            awaitingNews={false}
            viewer="company"
            names={{ company: '', student: firstName }}
          />
        </section>
      </div>

      <MoveDialog
        key={moving ?? 'none'}
        action={moving}
        name={firstName}
        isSaving={move.isPending || cancel.isPending}
        onClose={() => setMoving(null)}
        onConfirm={onMove}
      />
      {inviting && (
        <InterviewDialog
          name={firstName}
          request={needsNewTimes(application) ? lastRequest?.message : null}
          previous={interview ?? application.interviews.at(-1)}
          isSaving={propose.isPending}
          onClose={() => setInviting(false)}
          onSubmit={(proposal) =>
            propose.mutate(proposal, {
              onSuccess: () => {
                setInviting(false);
                toast.success(t('pipeline.interview.sent', { name: firstName }));
              },
              onError: showError,
            })
          }
        />
      )}
    </article>
  );
}
