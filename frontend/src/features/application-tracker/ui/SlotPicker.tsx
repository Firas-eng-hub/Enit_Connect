import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { futureSlots, type Interview } from '@/entities/application';
import { formatLongDay, formatTime, viewerTimeZone } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { Textarea } from '@/shared/ui/Textarea';
import { InterviewFacts } from './InterviewFacts';

interface SlotPickerProps {
  interview: Interview;
  company: string;
  now: number;
  isSaving: boolean;
  onConfirm: (slot: string) => void;
  onDecline: (message: string) => void;
}

const slotEnd = (slot: string, minutes: number) => new Date(slot).getTime() + minutes * 60 * 1000;

export function SlotPicker({ interview, company, now, isSaving, onConfirm, onDecline }: SlotPickerProps) {
  const { t } = useTranslation();
  const name = useId();
  const slots = futureSlots(interview, now);
  const [chosen, setChosen] = useState<string | null>(slots.length === 1 ? slots[0] : null);
  const [asking, setAsking] = useState(slots.length === 0);
  const [message, setMessage] = useState('');

  return (
    <section aria-labelledby={`${name}-title`} className="rounded-lg border border-line p-4 sm:p-5">
      <h3 id={`${name}-title`} className="text-lg">
        {slots.length ? t('applications.slots.title', { company }) : t('applications.slots.expired')}
      </h3>
      {slots.length > 0 && !asking && (
        <p className="mt-1 text-sm text-muted-foreground">
          {t('applications.slots.timeZone', { zone: viewerTimeZone() })}
        </p>
      )}

      {!asking ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (chosen) onConfirm(chosen);
          }}
        >
          <fieldset className="mt-4">
            <legend className="sr-only">{t('applications.slots.legend')}</legend>
            <div className="grid gap-2">
              {slots.map((slot) => (
                <label
                  key={slot}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-md border px-3.5 py-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                    chosen === slot ? 'border-ink bg-primary-50' : 'border-neutral-300 hover:border-neutral-400'
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    value={slot}
                    checked={chosen === slot}
                    onChange={() => setChosen(slot)}
                    className="h-4 w-4 accent-[rgb(var(--ink))]"
                  />
                  <span className="flex-1 font-medium text-ink">{formatLongDay(slot)}</span>
                  <span className="tabular-nums text-body">
                    {formatTime(slot)} – {formatTime(slotEnd(slot, interview.durationMinutes))}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <InterviewFacts interview={interview} company={company} className="mt-4" />

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!chosen} isLoading={isSaving}>
              {t('applications.slots.confirm')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setAsking(true)} disabled={isSaving}>
              {t('applications.slots.noneFit')}
            </Button>
          </div>
        </form>
      ) : (
        <form
          className="mt-3 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (message.trim()) onDecline(message.trim());
          }}
        >
          <Textarea
            id={`${name}-message`}
            label={t('applications.slots.askLabel')}
            placeholder={t('applications.slots.askPlaceholder')}
            value={message}
            maxLength={2000}
            rows={3}
            autoFocus={slots.length > 0}
            onChange={(event) => setMessage(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!message.trim()} isLoading={isSaving}>
              {t('applications.slots.askSend')}
            </Button>
            {slots.length > 0 && (
              <Button type="button" variant="ghost" onClick={() => setAsking(false)} disabled={isSaving}>
                {t('applications.slots.askBack')}
              </Button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
