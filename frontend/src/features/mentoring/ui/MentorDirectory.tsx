import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { MENTORING_TOPICS, useMentors, type Mentor, type MentoringTopic } from '@/entities/mentoring';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Input } from '@/shared/ui/Input';
import { PageState } from '@/shared/ui/PageState';
import { Select } from '@/shared/ui/Select';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useToastHelpers } from '@/shared/ui/Toast';
import { MentorEntry } from './MentorEntry';
import { RequestDialog } from './RequestDialog';

const PAGE = 20;

interface MentorDirectoryProps {
  /** Only people who work at this company, when coming from one of their offers. */
  company: string;
  onClearCompany: () => void;
  onOpenThread: (id: string) => void;
}

export function MentorDirectory({ company, onClearCompany, onOpenThread }: MentorDirectoryProps) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState<MentoringTopic | ''>('');
  const [limit, setLimit] = useState(PAGE);
  const [asking, setAsking] = useState<Mentor | null>(null);
  const { data, isPending, isError, isFetching, isPlaceholderData, refetch } = useMentors({ q, topic, company }, limit);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setLimit(PAGE);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const mentors = data?.mentors ?? [];
  const isFiltered = !!(q || topic || company);

  const action = (mentor: Mentor) => {
    if (mentor.mine) {
      return (
        <Button variant="secondary" onClick={() => onOpenThread(mentor.mine!.id)}>
          {t(mentor.mine.status === 'active' ? 'mentoring.openConversation' : 'mentoring.seeRequest')}
        </Button>
      );
    }
    if (!mentor.placesLeft) return <p className="text-sm text-muted-foreground">{t('mentoring.full')}</p>;
    return (
      <>
        <Button onClick={() => setAsking(mentor)}>{t('mentoring.ask')}</Button>
        <p className="mt-2 text-sm text-muted-foreground">{t('mentoring.places', { count: mentor.placesLeft })}</p>
      </>
    );
  };

  return (
    <div>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_16rem]">
        <Input
          id="mentor-search"
          type="search"
          aria-label={t('mentoring.searchLabel')}
          placeholder={t('mentoring.searchPlaceholder')}
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          id="mentor-topic"
          aria-label={t('mentoring.topicFilter')}
          value={topic}
          onChange={(event) => {
            setTopic(event.target.value as MentoringTopic | '');
            setLimit(PAGE);
          }}
          options={[
            { value: '', label: t('mentoring.anyTopic') },
            ...MENTORING_TOPICS.map((value) => ({ value, label: t(`mentoring.topics.${value}`) })),
          ]}
        />
      </div>
      {company && (
        <p className="mb-5 flex items-center gap-2 text-body">
          {t('mentoring.atCompany', { company })}
          <button
            type="button"
            onClick={onClearCompany}
            className="inline-flex items-center gap-1 rounded text-sm font-medium text-ink underline underline-offset-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            {t('mentoring.showAll')}
          </button>
        </p>
      )}

      <PageState
        loading={isPending}
        error={isError ? t('mentoring.loadFailed') : null}
        onRetry={refetch}
        isEmpty={mentors.length === 0}
        skeleton={<SkeletonList items={4} />}
        empty={
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState
              title={t(isFiltered ? 'mentoring.noMatch' : 'mentoring.noMentors')}
              description={t(isFiltered ? 'mentoring.noMatchHint' : 'mentoring.noMentorsHint')}
            />
          </div>
        }
      >
        <ul className={cn('divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface', isPlaceholderData && 'opacity-60')}>
          {mentors.map((mentor) => (
            <li key={mentor.id}>
              <MentorEntry mentor={mentor} action={action(mentor)} />
            </li>
          ))}
        </ul>
        {data && data.total > mentors.length && limit < 50 && (
          <div className="mt-5 text-center">
            <Button variant="secondary" isLoading={isFetching} onClick={() => setLimit(Math.min(limit + PAGE, 50))}>
              {t('mentoring.more')}
            </Button>
          </div>
        )}
      </PageState>

      {asking && (
        <RequestDialog
          key={asking.id}
          mentor={asking}
          initialTopic={topic}
          onClose={() => setAsking(null)}
          onSent={(id) => {
            toast.success(t('mentoring.request.sent', { name: asking.firstname }));
            setAsking(null);
            onOpenThread(id);
          }}
        />
      )}
    </div>
  );
}
