import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import httpClient from '@/shared/api/httpClient';
import type { Student } from '@/entities/student/types';
import { useMentorProfile, useMentorships } from '@/entities/mentoring';
import {
  Conversation,
  ConversationList,
  MentorDirectory,
  MentorEntry,
  MentorProfileForm,
} from '@/features/mentoring';
import { cn } from '@/shared/lib/utils';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { ErrorState, PageState } from '@/shared/ui/PageState';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/Tabs';

type Tab = 'find' | 'talks' | 'mentor';

function ConversationsTab({ activeId, onSelect, onFind }: { activeId: string | null; onSelect: (id: string | null) => void; onFind: () => void }) {
  const { t } = useTranslation();
  const { data = [], isPending, isError, refetch } = useMentorships();
  return (
    <PageState
      loading={isPending}
      error={isError ? t('mentoring.loadFailed') : null}
      onRetry={refetch}
      isEmpty={data.length === 0}
      empty={
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState
            title={t('mentoring.noTalks')}
            description={t('mentoring.noTalksHint')}
            action={{ label: t('mentoring.tabs.find'), onClick: onFind, icon: <></> }}
          />
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <div className={cn(activeId && 'hidden lg:block')}>
          <ConversationList mentorships={data} activeId={activeId} onSelect={onSelect} />
        </div>
        {activeId ? (
          <Conversation key={activeId} id={activeId} onBack={() => onSelect(null)} />
        ) : (
          <p className="hidden rounded-lg border border-dashed border-neutral-300 px-8 py-16 text-center text-body lg:block">
            {t('mentoring.chooseTalk')}
          </p>
        )}
      </div>
    </PageState>
  );
}

function MentorTab() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useMentorProfile();
  const { data: me } = useQuery({
    queryKey: ['student', 'me'],
    queryFn: async () => {
      const response = await httpClient.get<Student>(`/api/student/${localStorage.getItem('user_id')}`);
      return response.data;
    },
  });
  if (isError) return <ErrorState message={t('mentoring.loadFailed')} onRetry={refetch} />;
  return (
    <PageState loading={isPending}>
      {data && (
        <MentorProfileForm
          current={data}
          preview={(draft) => (
            <MentorEntry
              mentor={{
                id: '',
                firstname: me?.firstname ?? '',
                lastname: me?.lastname ?? '',
                picture: me?.picture ?? null,
                type: 'Alumni',
                class: me?.class ?? null,
                promotion: data.promotion,
                city: me?.city ?? null,
                country: me?.country ?? null,
                linkedin: null,
                workAt: draft.workAt || null,
                headline: draft.headline || t('mentoring.profile.headlineHint'),
                bio: draft.bio || null,
                topics: draft.topics,
                languages: draft.languages,
                placesLeft: draft.capacity,
              }}
            />
          )}
        />
      )}
    </PageState>
  );
}

/** Ask alumni for advice, talk with them, and (for alumni) offer help. Tab and conversation live in the URL. */
export function MentoringPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { data: mentorships = [] } = useMentorships();
  const { data: mine } = useMentorProfile();
  const threadId = params.get('m');
  const company = params.get('company') ?? '';
  const requested = params.get('tab');
  const tab: Tab = threadId || requested === 'talks' ? 'talks' : requested === 'mentor' && mine?.eligible !== false ? 'mentor' : 'find';
  const waiting = mentorships.reduce((sum, entry) => sum + (entry.unread ? 1 : 0), 0);

  return (
    <div>
      <PageHeader title={t('mentoring.title')} description={t('mentoring.subtitle')} />
      <Tabs value={tab} onValueChange={(value) => setParams(value === 'find' ? {} : { tab: value })}>
        <TabsList>
          <TabsTrigger value="find">{t('mentoring.tabs.find')}</TabsTrigger>
          <TabsTrigger value="talks">
            {waiting ? t('mentoring.tabs.talksWaiting', { count: waiting }) : t('mentoring.tabs.talks')}
          </TabsTrigger>
          {mine?.eligible && (
            <TabsTrigger value="mentor">{t(mine.profile ? 'mentoring.tabs.profile' : 'mentoring.tabs.become')}</TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="find">
          <MentorDirectory company={company} onClearCompany={() => setParams({})} onOpenThread={(id) => setParams({ m: id })} />
        </TabsContent>
        <TabsContent value="talks">
          <ConversationsTab
            activeId={threadId}
            onSelect={(id) => setParams(id ? { m: id } : { tab: 'talks' })}
            onFind={() => setParams({})}
          />
        </TabsContent>
        <TabsContent value="mentor">
          <MentorTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
