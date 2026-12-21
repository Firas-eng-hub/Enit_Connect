import {
  STAGES,
  needsNewTimes,
  openInterview,
  type Applicant,
  type ApplicationStatus,
  type CompanyApplication,
  type CompanyStatus,
} from '@/entities/application';

/** Columns of the stage rail: the five stages, then everything that ended. */
export const RAIL = [...STAGES, 'closed'] as const;
export type RailStage = (typeof RAIL)[number];

export const railStage = (status: ApplicationStatus): RailStage =>
  status === 'rejected' || status === 'withdrawn' ? 'closed' : status;

export const countByStage = (applications: CompanyApplication[]) => {
  const counts = Object.fromEntries(RAIL.map((stage) => [stage, 0])) as Record<RailStage, number>;
  for (const application of applications) counts[railStage(application.status)] += 1;
  return counts;
};

/** The company has something to do: open it, or offer other interview times. */
export const needsCompany = (application: CompanyApplication) =>
  application.status === 'pending' || needsNewTimes(application);

/** The company's turn first, then the most recent change. */
export const sortForCompany = (applications: CompanyApplication[]) =>
  [...applications].sort(
    (a, b) =>
      Number(needsCompany(b)) - Number(needsCompany(a)) ||
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

export type NextStep = { kind: 'move'; status: CompanyStatus } | { kind: 'interview' } | null;

/** The one step that usually comes next. Everything else stays reachable, less prominently. */
export function nextStep(application: CompanyApplication): NextStep {
  switch (application.status) {
    case 'pending':
    case 'reviewing':
      return { kind: 'move', status: 'shortlisted' };
    case 'shortlisted':
      return { kind: 'interview' };
    case 'interview': {
      const interview = openInterview(application);
      if (interview?.status === 'proposed') return null;
      return interview ? { kind: 'move', status: 'accepted' } : { kind: 'interview' };
    }
    case 'rejected':
      return { kind: 'move', status: 'reviewing' };
    default:
      return null;
  }
}

export const applicantName = (applicant: Applicant, fallback: string) =>
  [applicant.firstname, applicant.lastname].filter(Boolean).join(' ') || fallback;

/** Times typed into a date and a time field, in the viewer's time zone. Null when incomplete. */
export function slotFrom(date: string, time: string): string | null {
  if (!date || !time) return null;
  const value = new Date(`${date}T${time}`);
  return Number.isNaN(value.getTime()) ? null : value.toISOString();
}
