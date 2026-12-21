import type { ApplicationStatus, Interview } from './types';

interface WithInterviews {
  status: ApplicationStatus;
  interviews: Interview[];
}

export const isClosed = (status: ApplicationStatus) => status === 'rejected' || status === 'withdrawn';

/** The live interview, proposed or confirmed. There is never more than one. */
export const openInterview = (application: WithInterviews): Interview | null =>
  application.interviews.find((entry) => entry.status === 'proposed' || entry.status === 'confirmed') ?? null;

export const futureSlots = (interview: Interview, now = Date.now()) =>
  interview.slots.filter((slot) => new Date(slot).getTime() > now);

/** The company offered times and the student has not answered. */
export const needsStudent = (application: WithInterviews) =>
  !isClosed(application.status) && openInterview(application)?.status === 'proposed';

/** The student asked for other times and the company has not offered any. */
export const needsNewTimes = (application: WithInterviews) => {
  if (application.status !== 'interview' || openInterview(application)) return false;
  return application.interviews.at(-1)?.status === 'declined';
};

export const upcomingInterview = (application: WithInterviews, now = Date.now()): Interview | null => {
  const interview = openInterview(application);
  if (interview?.status !== 'confirmed' || !interview.chosenSlot) return null;
  const end = new Date(interview.chosenSlot).getTime() + interview.durationMinutes * 60 * 1000;
  return end > now ? interview : null;
};

/** An error `code` sent by the API with 4xx answers, if any. */
export const apiErrorCode = (err: unknown): string | null => {
  const data = (err as { response?: { data?: { code?: unknown } } })?.response?.data;
  return typeof data?.code === 'string' ? data.code : null;
};
