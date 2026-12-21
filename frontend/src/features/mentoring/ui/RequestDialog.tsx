import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRequestMentor, type Mentor, type MentoringTopic } from '@/entities/mentoring';
import { cn } from '@/shared/lib/utils';
import { Alert } from '@/shared/ui/Alert';
import { Button } from '@/shared/ui/Button';
import { Dialog } from '@/shared/ui/Dialog';
import { Textarea } from '@/shared/ui/Textarea';
import { mentoringError } from '../lib';

const MIN_LENGTH = 20;

interface RequestDialogProps {
  mentor: Mentor;
  initialTopic?: MentoringTopic | '';
  onClose: () => void;
  onSent: (mentorshipId: string) => void;
}

export function RequestDialog({ mentor, initialTopic, onClose, onSent }: RequestDialogProps) {
  const { t } = useTranslation();
  const request = useRequestMentor();
  const [topic, setTopic] = useState<MentoringTopic>(
    initialTopic && mentor.topics.includes(initialTopic) ? initialTopic : mentor.topics[0]
  );
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const tooShort = message.trim().length < MIN_LENGTH;

  return (
    <Dialog open onClose={onClose} size="xl" title={t('mentoring.request.title', { name: mentor.firstname })} description={t('mentoring.request.body', { name: mentor.firstname })}>
      <form
        noValidate
        className="space-y-5 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          setSubmitted(true);
          if (tooShort) return;
          request.mutate(
            { mentorId: mentor.id, topic, message: message.trim() },
            { onSuccess: (thread) => onSent(thread.id) }
          );
        }}
      >
        {request.isError && <Alert variant="danger">{mentoringError(request.error, t)}</Alert>}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">{t('mentoring.request.topic')}</legend>
          <div className="flex flex-wrap gap-2">
            {mentor.topics.map((value) => (
              <label
                key={value}
                className={cn(
                  'cursor-pointer rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold/60',
                  topic === value ? 'border-ink bg-ink text-white' : 'border-neutral-300 text-body hover:border-neutral-400'
                )}
              >
                <input
                  type="radio"
                  name="request-topic"
                  value={value}
                  checked={topic === value}
                  onChange={() => setTopic(value)}
                  className="sr-only"
                />
                {t(`mentoring.topics.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea
          id="request-message"
          label={t('mentoring.request.message')}
          placeholder={t('mentoring.request.placeholder')}
          rows={6}
          maxLength={2000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          error={submitted && tooShort ? t('mentoring.request.tooShort') : undefined}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" isLoading={request.isPending}>{t('mentoring.request.send')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
