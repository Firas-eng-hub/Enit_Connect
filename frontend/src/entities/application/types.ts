import type { StoredFile } from '@/entities/document';
import type { OfferType } from '@/entities/offer/types';

/** Stages in order. "pending" means sent and not opened yet. */
export const STAGES = ['pending', 'reviewing', 'shortlisted', 'interview', 'accepted'] as const;
export type Stage = (typeof STAGES)[number];
export type ApplicationStatus = Stage | 'rejected' | 'withdrawn';

export type ApplicationEventType =
  | 'applied'
  | 'viewed'
  | 'status'
  | 'withdrawn'
  | 'interview_proposed'
  | 'interview_confirmed'
  | 'interview_declined'
  | 'interview_cancelled';

export interface ApplicationEvent {
  type: ApplicationEventType;
  /** Stage the application is in after the event. */
  status: ApplicationStatus;
  actor: 'student' | 'company';
  message: string | null;
  slot: string | null;
  at: string;
}

export type InterviewMode = 'video' | 'onsite' | 'phone';
export type InterviewStatus = 'proposed' | 'confirmed' | 'declined' | 'cancelled';

export interface Interview {
  id: string;
  status: InterviewStatus;
  mode: InterviewMode;
  location: string | null;
  note: string | null;
  durationMinutes: number;
  slots: string[];
  chosenSlot: string | null;
  createdAt: string;
}

interface ApplicationBase {
  id: string;
  status: ApplicationStatus;
  body: string | null;
  /** The CV exactly as it was sent, even if the student changed or deleted it since. */
  cv: StoredFile | null;
  portfolioUrl: string | null;
  appliedAt: string;
  updatedAt: string;
  events: ApplicationEvent[];
  interviews: Interview[];
}

/** An application as its student sees it. */
export interface StudentApplication extends ApplicationBase {
  offer: { id: string; title: string; type: OfferType; start: string | null; end: string | null };
  company: { id: string; name: string; logo: string | null; city: string | null; website: string | null } | null;
  mentorsAtCompany: number;
}

export interface Applicant {
  id: string | null;
  deleted: boolean;
  firstname: string | null;
  lastname: string | null;
  type: string | null;
  class: string | null;
  promotion: string | null;
  picture: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  linkedin: string | null;
  aboutme: string | null;
}

/** An application as the company that owns the offer sees it. */
export interface CompanyApplication extends ApplicationBase {
  applicant: Applicant;
}

export interface OfferPipeline {
  offer: { id: string; title: string; type: OfferType; start: string | null; end: string | null; createdAt: string };
  applications: CompanyApplication[];
}

export type CompanyStatus = Exclude<ApplicationStatus, 'pending' | 'withdrawn'>;

export interface NewApplication {
  offerId: string;
  body: string;
  cvId?: string;
  portfolioUrl?: string;
}

export interface InterviewProposal {
  mode: InterviewMode;
  location?: string;
  note?: string;
  durationMinutes: number;
  slots: string[];
}
