import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MENTORING_LANGUAGES,
  MENTORING_TOPICS,
  useSaveMentorProfile,
  type MentorProfileInput,
  type MyMentorProfile,
} from '@/entities/mentoring';
import { cn } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Input } from '@/shared/ui/Input';
import { Select } from '@/shared/ui/Select';
import { Textarea } from '@/shared/ui/Textarea';
import { useToastHelpers } from '@/shared/ui/Toast';
import { mentoringError } from '../lib';

interface ChoiceProps<Value extends string> {
  legend: string;
  hint?: string;
  error?: string;
  values: readonly Value[];
  selected: Value[];
  label: (value: Value) => string;
  onChange: (selected: Value[]) => void;
}

function Choices<Value extends string>({ legend, hint, error, values, selected, label, onChange }: ChoiceProps<Value>) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {values.map((value) => {
          const checked = selected.includes(value);
          return (
            <label
              key={value}
              className={cn(
                'cursor-pointer rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                checked ? 'border-ink bg-ink text-white' : 'border-neutral-300 text-body hover:border-neutral-400'
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onChange(checked ? selected.filter((entry) => entry !== value) : [...selected, value])}
                className="sr-only"
              />
              {label(value)}
            </label>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-sm text-danger-600">{error}</p>}
    </fieldset>
  );
}

interface MentorProfileFormProps {
  current: MyMentorProfile;
  preview: (draft: MentorProfileInput) => ReactNode;
}

export function MentorProfileForm({ current, preview }: MentorProfileFormProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const save = useSaveMentorProfile();
  const { profile } = current;
  const [draft, setDraft] = useState<MentorProfileInput>({
    headline: profile?.headline ?? '',
    bio: profile?.bio ?? '',
    workAt: current.workAt ?? '',
    topics: profile?.topics ?? [],
    languages: profile?.languages ?? [],
    capacity: profile?.capacity ?? 3,
    accepting: profile?.accepting ?? true,
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (change: Partial<MentorProfileInput>) => setDraft((value) => ({ ...value, ...change }));

  const headlineError = draft.headline.trim() ? undefined : t('mentoring.profile.headlineMissing');
  const topicsError = draft.topics.length ? undefined : t('mentoring.profile.topicsMissing');
  const languagesError = draft.languages.length ? undefined : t('mentoring.profile.languagesMissing');

  const submit = (input: MentorProfileInput) => {
    setSubmitted(true);
    if (headlineError || topicsError || languagesError) return;
    save.mutate(
      { ...input, headline: input.headline.trim(), bio: input.bio?.trim() || undefined, workAt: input.workAt?.trim() || undefined },
      {
        onSuccess: () => toast.success(t(input.accepting ? 'mentoring.profile.saved' : 'mentoring.profile.paused')),
        onError: (err) => toast.error(mentoringError(err, t)),
      }
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        noValidate
        className="space-y-5 rounded-lg border border-line bg-surface p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          submit({ ...draft, accepting: true });
        }}
      >
        {profile && !profile.accepting && <Alert variant="info">{t('mentoring.profile.pausedNow')}</Alert>}
        <Input
          id="mentor-headline"
          label={t('mentoring.profile.headline')}
          placeholder={t('mentoring.profile.headlineHint')}
          value={draft.headline}
          maxLength={140}
          onChange={(event) => set({ headline: event.target.value })}
          error={submitted ? headlineError : undefined}
        />
        <Input
          id="mentor-work"
          label={t('mentoring.profile.workAt')}
          helperText={t('mentoring.profile.workAtHint')}
          value={draft.workAt}
          maxLength={150}
          onChange={(event) => set({ workAt: event.target.value })}
        />
        <Textarea
          id="mentor-bio"
          label={t('mentoring.profile.bio')}
          placeholder={t('mentoring.profile.bioHint')}
          rows={5}
          value={draft.bio}
          maxLength={2000}
          onChange={(event) => set({ bio: event.target.value })}
        />
        <Choices
          legend={t('mentoring.profile.topics')}
          values={MENTORING_TOPICS}
          selected={draft.topics}
          label={(value) => t(`mentoring.topics.${value}`)}
          onChange={(topics) => set({ topics })}
          error={submitted ? topicsError : undefined}
        />
        <Choices
          legend={t('mentoring.profile.languages')}
          values={MENTORING_LANGUAGES}
          selected={draft.languages}
          label={(value) => t(`mentoring.languages.${value}`)}
          onChange={(languages) => set({ languages })}
          error={submitted ? languagesError : undefined}
        />
        <Select
          id="mentor-capacity"
          label={t('mentoring.profile.capacity')}
          value={String(draft.capacity)}
          onChange={(event) => set({ capacity: Number(event.target.value) })}
          options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: t('mentoring.profile.capacityValue', { count: i + 1 }) }))}
        />
        <div className="flex flex-wrap gap-2 border-t border-line pt-5">
          <Button type="submit" isLoading={save.isPending}>
            {t(profile?.accepting ? 'mentoring.profile.save' : 'mentoring.profile.publish')}
          </Button>
          {profile?.accepting && (
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => submit({ ...draft, accepting: false })}
            >
              {t('mentoring.profile.pause')}
            </Button>
          )}
        </div>
      </form>
      <section aria-labelledby="preview-title" className="lg:sticky lg:top-20">
        <h2 id="preview-title" className="mb-2 text-base md:text-base">{t('mentoring.profile.preview')}</h2>
        <div className="rounded-lg border border-line bg-surface">{preview(draft)}</div>
      </section>
    </div>
  );
}
