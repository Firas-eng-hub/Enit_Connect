export const MENTORING_TOPICS = [
  'cv', 'interviews', 'internship', 'first_job', 'company', 'technical', 'abroad', 'research', 'startup',
] as const;
export type MentoringTopic = (typeof MENTORING_TOPICS)[number];

export const MENTORING_LANGUAGES = ['ar', 'fr', 'en'] as const;
export type MentoringLanguage = (typeof MENTORING_LANGUAGES)[number];

export type MentorshipStatus = 'pending' | 'active' | 'declined' | 'cancelled' | 'ended';

export interface PersonSummary {
  id: string;
  firstname: string;
  lastname: string;
  picture: string | null;
  type: string | null;
  class: string | null;
  promotion: string | null;
  workAt: string | null;
  city: string | null;
  country: string | null;
  linkedin: string | null;
}

export interface Mentor extends PersonSummary {
  headline: string;
  bio: string | null;
  topics: MentoringTopic[];
  languages: MentoringLanguage[];
  placesLeft: number;
  /** My live request or conversation with this mentor. */
  mine: { id: string; status: MentorshipStatus } | null;
}

export interface MentorFilters {
  q?: string;
  topic?: MentoringTopic | '';
  company?: string;
}

export interface MentorProfile {
  headline: string;
  bio: string | null;
  topics: MentoringTopic[];
  languages: MentoringLanguage[];
  capacity: number;
  accepting: boolean;
}

export interface MyMentorProfile {
  /** Only alumni can mentor. */
  eligible: boolean;
  workAt: string | null;
  promotion: string | null;
  profile: MentorProfile | null;
}

export interface MentorProfileInput extends Omit<MentorProfile, 'bio'> {
  bio?: string;
  workAt?: string;
}

export interface Mentorship {
  id: string;
  /** My side of it. */
  role: 'mentor' | 'mentee';
  status: MentorshipStatus;
  topic: MentoringTopic;
  other: PersonSummary;
  createdAt: string;
  respondedAt: string | null;
  closedAt: string | null;
  unread?: number;
  lastMessage?: { body: string; mine: boolean; at: string } | null;
}

export interface MentorshipMessage {
  id: string;
  mine: boolean;
  body: string;
  at: string;
}

export interface MentorshipThread extends Mentorship {
  messages: MentorshipMessage[];
}
