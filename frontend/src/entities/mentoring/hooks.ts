import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mentoringApi } from './api';
import type { MentorFilters, Mentorship, MentorshipThread } from './types';

const ROOT = 'mentoring';
const MENTORS = [ROOT, 'mentors'] as const;
const PROFILE = [ROOT, 'profile'] as const;
const MENTORSHIPS = [ROOT, 'mentorships'] as const;
const threadKey = (id: string) => [ROOT, 'thread', id] as const;

// The API allows a limited number of requests per person, so an open conversation asks once a minute.
const THREAD_REFRESH_MS = 60_000;

export const useMentors = (filters: MentorFilters, limit: number) =>
  useQuery({
    queryKey: [...MENTORS, filters, limit],
    queryFn: () => mentoringApi.listMentors(filters, limit),
    placeholderData: keepPreviousData,
  });

export const useMentorProfile = () => useQuery({ queryKey: PROFILE, queryFn: mentoringApi.getProfile });

export function useSaveMentorProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mentoringApi.saveProfile,
    onSuccess: (saved) => queryClient.setQueryData(PROFILE, saved),
  });
}

export const useMentorships = () =>
  useQuery({ queryKey: MENTORSHIPS, queryFn: mentoringApi.listMentorships, staleTime: 30_000, refetchOnWindowFocus: true });

export function useThread(id: string | null) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: threadKey(id ?? ''),
    queryFn: async () => {
      const thread = await mentoringApi.getThread(id!);
      updateSummary(queryClient, thread);
      return thread;
    },
    enabled: !!id,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.status === 'active' ? THREAD_REFRESH_MS : false),
  });
}

/** Keep the conversation list in step with a thread that was just read or changed. */
function updateSummary(queryClient: ReturnType<typeof useQueryClient>, thread: MentorshipThread) {
  const { messages, ...summary } = thread;
  const last = messages.at(-1);
  queryClient.setQueryData<Mentorship[]>(MENTORSHIPS, (list) =>
    list?.map((entry) =>
      entry.id === thread.id
        ? { ...summary, unread: 0, lastMessage: last ? { body: last.body, mine: last.mine, at: last.at } : null }
        : entry
    )
  );
}

/** A change to a mentorship. The answer is the full conversation, which goes straight on screen. */
export function useThreadChange<Input>(change: (input: Input) => Promise<MentorshipThread>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (thread) => {
      queryClient.setQueryData(threadKey(thread.id), thread);
      updateSummary(queryClient, thread);
      // Places left and "already asked" may have changed.
      queryClient.invalidateQueries({ queryKey: MENTORS, refetchType: 'none' });
    },
    onError: () => queryClient.invalidateQueries({ queryKey: [ROOT, 'thread'] }),
  });
}

export function useRequestMentor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: mentoringApi.request,
    onSuccess: (thread) => queryClient.setQueryData(threadKey(thread.id), thread),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: MENTORSHIPS });
      queryClient.invalidateQueries({ queryKey: MENTORS });
    },
  });
}
