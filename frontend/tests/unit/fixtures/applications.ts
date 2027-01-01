import type { ApplicationEvent, CompanyApplication, Interview, StudentApplication } from '@/entities/application';

export const NOW = new Date('2027-01-20T12:00:00Z').getTime();
export const daysFromNow = (days: number) => new Date(NOW + days * 86_400_000).toISOString();

export const event = (
  type: ApplicationEvent['type'],
  status: ApplicationEvent['status'],
  days: number,
  more: Partial<ApplicationEvent> = {}
): ApplicationEvent => ({ type, status, actor: 'company', message: null, slot: null, at: daysFromNow(days), ...more });

export const interview = (more: Partial<Interview> = {}): Interview => ({
  id: 'interview-1',
  status: 'proposed',
  mode: 'video',
  location: 'https://meet.example.com/room',
  note: null,
  durationMinutes: 45,
  slots: [daysFromNow(2), daysFromNow(3)],
  chosenSlot: null,
  createdAt: daysFromNow(-1),
  ...more,
});

export const application = (more: Partial<StudentApplication> = {}): StudentApplication => {
  const events = more.events ?? [event('applied', 'pending', -10, { actor: 'student' })];
  return {
    id: 'application-1',
    status: events[events.length - 1].status,
    body: 'Hello',
    cv: null,
    portfolioUrl: null,
    appliedAt: events[0].at,
    updatedAt: events[events.length - 1].at,
    interviews: [],
    offer: { id: 'offer-1', title: 'Backend internship', type: 'PFE', start: null, end: null },
    company: { id: 'company-1', name: 'Vermeg', logo: null, city: 'Tunis', website: null },
    mentorsAtCompany: 0,
    ...more,
    events,
  };
};

export const companyApplication = (more: Partial<CompanyApplication> = {}): CompanyApplication => {
  const { id, status, body, cv, portfolioUrl, appliedAt, updatedAt, interviews, events } = application(more as Partial<StudentApplication>);
  return {
    id, status, body, cv, portfolioUrl, appliedAt, updatedAt, interviews, events,
    applicant: {
      id: 'student-1', deleted: false, firstname: 'Amira', lastname: 'Ben Salah', type: 'Student', class: '3rd CS 1',
      promotion: '2027', picture: null, email: 'amira@example.com', phone: null, city: 'Tunis', country: null,
      linkedin: null, aboutme: null,
    },
    ...more,
  };
};
