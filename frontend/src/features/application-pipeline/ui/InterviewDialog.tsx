import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import type { Interview, InterviewMode, InterviewProposal } from '@/entities/application';
import { DAY_MS, formatWeekday, viewerTimeZone } from '@/shared/lib/dates';
import { cn } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { slotFrom } from '../model';

const MODES: InterviewMode[] = ['video', 'onsite', 'phone'];
const DURATIONS = [20, 30, 45, 60, 90, 120];
const MAX_SLOTS = 6;

interface InterviewDialogProps {
  name: string;
  /** What the applicant wrote when they asked for other times. */
  request?: string | null;
  /** The previous interview, to start from the same format and place. */
  previous?: Interview;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (proposal: InterviewProposal) => void;
}

const pad = (value: number) => String(value).padStart(2, '0');
const toDateInput = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The next working day, two days ahead at the earliest. */
const firstDate = () => {
  const date = new Date(Date.now() + 2 * DAY_MS);
  while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
  return toDateInput(date);
};

const isWebUrl = (value: string) => {
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
};

export function InterviewDialog({ name, request, previous, isSaving, onClose, onSubmit }: InterviewDialogProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<InterviewMode>(previous?.mode ?? 'video');
  const [location, setLocation] = useState(previous?.location ?? '');
  const [duration, setDuration] = useState(String(previous?.durationMinutes ?? 45));
  const [note, setNote] = useState('');
  const [rows, setRows] = useState(() => [
    { key: 0, date: firstDate(), time: '10:00' },
    { key: 1, date: firstDate(), time: '14:00' },
  ]);
  const [submitted, setSubmitted] = useState(false);
  const [now] = useState(() => Date.now());

  const update = (key: number, change: Partial<{ date: string; time: string }>) =>
    setRows((list) => list.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const addRow = () =>
    setRows((list) => {
      const last = list[list.length - 1];
      return [...list, { key: last.key + 1, date: last.date, time: last.time }];
    });

  const slots = rows.map((row) => slotFrom(row.date, row.time));
  const rowError = (index: number) => {
    const slot = slots[index];
    if (!slot) return t('pipeline.interview.slotMissing');
    if (new Date(slot).getTime() <= now) return t('pipeline.interview.slotPast');
    if (slots.indexOf(slot) !== index) return t('pipeline.interview.slotTwice');
    return null;
  };
  const place = location.trim();
  const placeError =
    mode === 'onsite' && !place
      ? t('pipeline.interview.addressMissing')
      : mode === 'video' && place && !isWebUrl(place)
        ? t('pipeline.interview.linkInvalid')
        : undefined;
  const isValid = !placeError && rows.every((_, index) => !rowError(index));

  const durations = [...new Set([...DURATIONS, Number(duration)])].sort((a, b) => a - b);

  return (
    <Dialog open onClose={onClose} size="xl" title={t('pipeline.interview.title', { name })} description={t('pipeline.interview.body', { name })}>
      <form
        noValidate
        className="space-y-5 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (!isValid) return;
          onSubmit({
            mode,
            location: place || undefined,
            note: note.trim() || undefined,
            durationMinutes: Number(duration),
            slots: slots as string[],
          });
        }}
      >
        {request && (
          <Alert variant="info" title={t('pipeline.interview.asked', { name })}>
            <span className="whitespace-pre-line">{request}</span>
          </Alert>
        )}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">{t('pipeline.interview.format')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {MODES.map((value) => (
              <label
                key={value}
                className={cn(
                  'flex h-10 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                  mode === value ? 'border-ink bg-primary-50 text-ink' : 'border-neutral-300 text-body hover:border-neutral-400'
                )}
              >
                <input
                  type="radio"
                  name="interview-mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => {
                    setMode(value);
                    setLocation(value === previous?.mode ? (previous.location ?? '') : '');
                  }}
                  className="sr-only"
                />
                {t(`applications.modes.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <Input
            id="interview-location"
            type={mode === 'video' ? 'url' : 'text'}
            label={t(`pipeline.interview.place.${mode}`)}
            placeholder={t(`pipeline.interview.placeHint.${mode}`)}
            value={location}
            maxLength={500}
            onChange={(event) => setLocation(event.target.value)}
            error={submitted ? placeError : undefined}
          />
          <Select
            id="interview-duration"
            label={t('pipeline.interview.duration')}
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            options={durations.map((minutes) => ({ value: String(minutes), label: t('applications.minutes', { count: minutes }) }))}
          />
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('pipeline.interview.slots')}</legend>
          <p className="mb-2 text-sm text-muted-foreground">
            {t('pipeline.interview.slotsHint', { name, zone: viewerTimeZone() })}
          </p>
          <ul className="space-y-2">
            {rows.map((row, index) => {
              const slot = slots[index];
              const error = submitted ? rowError(index) : null;
              return (
                <li key={row.key}>
                  <div className="flex items-center gap-2">
                    <Input
                      id={`slot-date-${row.key}`}
                      type="date"
                      aria-label={t('pipeline.interview.slotDate', { n: index + 1 })}
                      min={toDateInput(new Date())}
                      value={row.date}
                      onChange={(event) => update(row.key, { date: event.target.value })}
                    />
                    <div className="w-32 shrink-0">
                      <Input
                        id={`slot-time-${row.key}`}
                        type="time"
                        aria-label={t('pipeline.interview.slotTime', { n: index + 1 })}
                        value={row.time}
                        onChange={(event) => update(row.key, { time: event.target.value })}
                      />
                    </div>
                    <span className="hidden w-28 shrink-0 text-sm text-muted-foreground sm:block">{slot ? formatWeekday(slot) : ''}</span>
                    <button
                      type="button"
                      disabled={rows.length === 1}
                      onClick={() => setRows((list) => list.filter((entry) => entry.key !== row.key))}
                      aria-label={t('pipeline.interview.removeSlot', { n: index + 1 })}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-ink disabled:invisible"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  {error && <p className="mt-1 text-sm text-danger-600">{error}</p>}
                </li>
              );
            })}
          </ul>
          {rows.length < MAX_SLOTS && (
            <Button type="button" variant="ghost" size="sm" className="-ms-2 mt-2" onClick={addRow} leftIcon={<Plus className="h-4 w-4" />}>
              {t('pipeline.interview.addSlot')}
            </Button>
          )}
        </fieldset>

        <Textarea
          id="interview-note"
          label={t('pipeline.interview.note', { name })}
          placeholder={t('pipeline.interview.noteHint')}
          value={note}
          rows={3}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
        />

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={isSaving}>{t('pipeline.interview.send', { count: rows.length })}</Button>
        </div>
      </form>
    </Dialog>
  );
}
