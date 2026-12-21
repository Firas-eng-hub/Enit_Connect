import httpClient from '@/shared/api/httpClient';
import type {
  Mentor,
  MentorFilters,
  MentorProfileInput,
  Mentorship,
  MentorshipThread,
  MentoringTopic,
  MyMentorProfile,
} from './types';

const BASE = '/api/mentoring';
const data = <T>(request: Promise<{ data: T }>) => request.then((response) => response.data);

export const mentoringApi = {
  listMentors: ({ q, topic, company }: MentorFilters, limit: number) =>
    data(
      httpClient.get<{ total: number; mentors: Mentor[] }>(`${BASE}/mentors`, {
        params: { q: q || undefined, topic: topic || undefined, company: company || undefined, limit },
      })
    ),
  getProfile: () => data(httpClient.get<MyMentorProfile>(`${BASE}/profile`)),
  saveProfile: (profile: MentorProfileInput) => data(httpClient.put<MyMentorProfile>(`${BASE}/profile`, profile)),

  listMentorships: () => data(httpClient.get<Mentorship[]>(`${BASE}/requests`)),
  getThread: (id: string) => data(httpClient.get<MentorshipThread>(`${BASE}/requests/${id}`)),
  request: (input: { mentorId: string; topic: MentoringTopic; message: string }) =>
    data(httpClient.post<MentorshipThread>(`${BASE}/requests`, input)),
  respond: (id: string, accept: boolean, message?: string) =>
    data(httpClient.post<MentorshipThread>(`${BASE}/requests/${id}/respond`, { accept, message })),
  sendMessage: (id: string, body: string) =>
    data(httpClient.post<MentorshipThread>(`${BASE}/requests/${id}/messages`, { body })),
  close: (id: string) => data(httpClient.post<MentorshipThread>(`${BASE}/requests/${id}/close`)),
};
