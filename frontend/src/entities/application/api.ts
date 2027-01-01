import httpClient from '@/shared/api/httpClient';
import type {
  CompanyApplication,
  CompanyStatus,
  InterviewProposal,
  NewApplication,
  OfferPipeline,
  StudentApplication,
} from './types';

const BASE = '/api/applications';
const data = <T>(request: Promise<{ data: T }>) => request.then((response) => response.data);

/** Every change answers with the full, updated application. */
export const applicationApi = {
  // Student
  listMine: () => data(httpClient.get<StudentApplication[]>(BASE)),
  apply: ({ offerId, ...application }: NewApplication) =>
    data(httpClient.post<{ applicationId: string }>(`/api/student/apply/${offerId}`, application)),
  withdraw: (id: string, message?: string) =>
    data(httpClient.post<StudentApplication>(`${BASE}/${id}/withdraw`, { message })),
  confirmInterview: (interviewId: string, slot: string) =>
    data(httpClient.post<StudentApplication>(`${BASE}/interviews/${interviewId}/respond`, { slot })),
  declineInterview: (interviewId: string, message: string) =>
    data(httpClient.post<StudentApplication>(`${BASE}/interviews/${interviewId}/respond`, { message })),

  // Company
  listForOffer: (offerId: string) => data(httpClient.get<OfferPipeline>(`${BASE}/offer/${offerId}`)),
  markViewed: (id: string) => data(httpClient.post<CompanyApplication>(`${BASE}/${id}/viewed`)),
  changeStatus: (id: string, status: CompanyStatus, message?: string) =>
    data(httpClient.patch<CompanyApplication>(`${BASE}/${id}/status`, { status, message })),
  proposeInterview: (id: string, proposal: InterviewProposal) =>
    data(httpClient.post<CompanyApplication>(`${BASE}/${id}/interviews`, proposal)),
  cancelInterview: (interviewId: string, message?: string) =>
    data(httpClient.post<CompanyApplication>(`${BASE}/interviews/${interviewId}/cancel`, { message })),

  // Both
  downloadCalendar: (interviewId: string) =>
    data(httpClient.get<Blob>(`${BASE}/interviews/${interviewId}/calendar.ics`, { responseType: 'blob' })),
};
