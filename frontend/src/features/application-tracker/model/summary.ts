import {
  isClosed,
  needsStudent,
  upcomingInterview,
  type StudentApplication,
} from '@/entities/application';
import { DAY_MS } from '@/shared/lib/dates';

export type Headline =
  | { kind: 'chooseTime' | 'offer' | 'shortlisted'; application: StudentApplication }
  | { kind: 'interview'; application: StudentApplication; slot: string }
  | { kind: 'waiting'; count: number }
  | { kind: 'allClosed' }
  | { kind: 'empty' };

const FRESH_DAYS = 10;

const lastEventAt = (application: StudentApplication) =>
  new Date(application.events.at(-1)?.at ?? application.updatedAt).getTime();

const isFresh = (application: StudentApplication, now: number) => now - lastEventAt(application) < FRESH_DAYS * DAY_MS;

/** The one thing the student should know first. */
export function pickHeadline(applications: StudentApplication[], now: number): Headline {
  if (!applications.length) return { kind: 'empty' };

  const waitingForStudent = applications.find(needsStudent);
  if (waitingForStudent) return { kind: 'chooseTime', application: waitingForStudent };

  const interviews = applications
    .map((application) => ({ application, slot: upcomingInterview(application, now)?.chosenSlot }))
    .filter((entry): entry is { application: StudentApplication; slot: string } => !!entry.slot)
    .sort((a, b) => new Date(a.slot).getTime() - new Date(b.slot).getTime());
  if (interviews.length) return { kind: 'interview', ...interviews[0] };

  const offer = applications.find((entry) => entry.status === 'accepted' && isFresh(entry, now));
  if (offer) return { kind: 'offer', application: offer };

  const shortlisted = applications.find((entry) => entry.status === 'shortlisted' && isFresh(entry, now));
  if (shortlisted) return { kind: 'shortlisted', application: shortlisted };

  const open = applications.filter((entry) => !isClosed(entry.status) && entry.status !== 'accepted').length;
  if (open) return { kind: 'waiting', count: open };
  const accepted = applications.find((entry) => entry.status === 'accepted');
  return accepted ? { kind: 'offer', application: accepted } : { kind: 'allClosed' };
}

export interface ApplicationGroup {
  key: 'yourTurn' | 'inProgress' | 'closed';
  applications: StudentApplication[];
}

/** What needs the student, what is moving, what is over. Most recent news first in each. */
export function groupApplications(applications: StudentApplication[]): ApplicationGroup[] {
  const sorted = [...applications].sort((a, b) => lastEventAt(b) - lastEventAt(a));
  const groups: ApplicationGroup[] = [
    { key: 'yourTurn', applications: sorted.filter(needsStudent) },
    { key: 'inProgress', applications: sorted.filter((entry) => !needsStudent(entry) && !isClosed(entry.status)) },
    { key: 'closed', applications: sorted.filter((entry) => isClosed(entry.status)) },
  ];
  return groups.filter((group) => group.applications.length);
}

export const companyName = (application: StudentApplication, fallback: string) =>
  application.company?.name ?? fallback;
