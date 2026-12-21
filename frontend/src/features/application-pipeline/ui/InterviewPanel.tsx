import { useTranslation } from 'react-i18next';
import type { CompanyApplication, Interview } from '@/entities/application';
import { InterviewFacts } from '@/features/application-tracker';
import { formatLongDay, formatRelativeDay, formatTime } from '@/shared/lib/dates';
import { Button } from '@/shared/ui/Button';

interface InterviewPanelProps {
  application: CompanyApplication;
  interview: Interview;
  name: string;
  now: number;
  onReplace: () => void;
  onCancel: () => void;
}

/** The live interview: the agreed time, or the times waiting for the applicant's choice. */
export function InterviewPanel({ interview, name, now, onReplace, onCancel }: InterviewPanelProps) {
  const { t } = useTranslation();
  const agreed = interview.status === 'confirmed' ? interview.chosenSlot : null;
  return (
    <section aria-labelledby="interview-title" className="rounded-lg border border-line p-4 sm:p-5">
      <h3 id="interview-title" className="text-lg">
        {agreed ? t('pipeline.interview.agreed') : t('pipeline.interview.waiting', { name })}
      </h3>
      {agreed ? (
        <p className="mt-1 text-xl font-semibold text-ink">
          {formatLongDay(agreed)}, <span className="tabular-nums">{formatTime(agreed)}</span>
          <span className="ms-2 text-sm font-normal text-gold-700">{formatRelativeDay(agreed, now)}</span>
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {interview.slots.map((slot) => (
            <li key={slot} className={new Date(slot).getTime() > now ? 'text-ink' : 'text-muted-foreground line-through'}>
              {formatLongDay(slot)}, <span className="tabular-nums">{formatTime(slot)}</span>
            </li>
          ))}
        </ul>
      )}
      <InterviewFacts interview={interview} company={name} linkable viewer="company" className="mt-3" />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={onReplace}>{t('pipeline.interview.replace')}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>{t('pipeline.interview.cancel')}</Button>
      </div>
    </section>
  );
}
