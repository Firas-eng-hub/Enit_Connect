import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarPlus } from 'lucide-react';
import { applicationApi, type Interview } from '@/entities/application';
import { formatRelativeDay, formatTime, viewerTimeZone } from '@/shared/lib/dates';
import { displayLocale } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Textarea } from '@/shared/ui/Textarea';
import { useToastHelpers } from '@/shared/ui/Toast';
import { InterviewFacts } from './InterviewFacts';
import './board.css';

interface InterviewPassProps {
  interview: Interview & { chosenSlot: string };
  company: string;
  now: number;
  isSaving: boolean;
  onDecline: (message: string) => void;
}

const part = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString(displayLocale(), options);

/** The agreed interview, as a ticket: when on the stub, how and where on the rest. */
export function InterviewPass({ interview, company, now, isSaving, onDecline }: InterviewPassProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const { chosenSlot } = interview;
  const end = new Date(chosenSlot).getTime() + interview.durationMinutes * 60 * 1000;

  const addToCalendar = async () => {
    setIsDownloading(true);
    try {
      const url = URL.createObjectURL(await applicationApi.downloadCalendar(interview.id));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'interview.ics';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error(t('applications.pass.calendarFailed'));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section aria-label={t('applications.pass.label', { company })}>
      <div className="trk-pass flex flex-col rounded-lg border border-line bg-canvas sm:flex-row">
        <div className="flex items-center gap-4 p-5 sm:w-44 sm:flex-col sm:items-start sm:gap-0">
          <p className="order-2 sm:order-1">
            <span className="block text-sm text-body">{part(chosenSlot, { weekday: 'long' })}</span>
            <span className="block font-medium text-ink sm:hidden">{part(chosenSlot, { month: 'long' })}</span>
          </p>
          <p className="order-1 text-4xl font-semibold tabular-nums text-ink sm:order-2">{part(chosenSlot, { day: 'numeric' })}</p>
          <p className="order-3 hidden font-medium text-ink sm:block">{part(chosenSlot, { month: 'long' })}</p>
          <p className="order-4 ms-auto text-sm text-gold-700 sm:ms-0 sm:mt-3">{formatRelativeDay(chosenSlot, now)}</p>
        </div>
        <div className="trk-pass-tear flex-1 border-t border-dashed border-neutral-300 p-5 sm:border-s sm:border-t-0">
          <h3 className="text-lg">{t('applications.pass.title', { company })}</h3>
          <p className="mt-1 text-xl font-semibold tabular-nums text-ink">
            {formatTime(chosenSlot)} – {formatTime(end)}
          </p>
          <p className="text-sm text-muted-foreground">{t('applications.slots.timeZone', { zone: viewerTimeZone() })}</p>
          <InterviewFacts interview={interview} company={company} linkable className="mt-4" />
          <div className="mt-5 flex flex-wrap gap-2">
            <Button size="sm" onClick={addToCalendar} isLoading={isDownloading} leftIcon={<CalendarPlus className="h-4 w-4" />}>
              {t('applications.pass.addToCalendar')}
            </Button>
            {!asking && (
              <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
                {t('applications.pass.cantMakeIt')}
              </Button>
            )}
          </div>
        </div>
      </div>

      {asking && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (message.trim()) onDecline(message.trim());
          }}
        >
          <Textarea
            id="pass-decline"
            label={t('applications.slots.askLabel')}
            placeholder={t('applications.slots.askPlaceholder')}
            value={message}
            maxLength={2000}
            rows={3}
            autoFocus
            onChange={(event) => setMessage(event.target.value)}
          />
          <p className="text-sm text-muted-foreground">{t('applications.pass.declineWarning')}</p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!message.trim()} isLoading={isSaving}>{t('applications.slots.askSend')}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(false)}>{t('applications.pass.keep')}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
