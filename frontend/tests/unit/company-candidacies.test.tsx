/**
 * @vitest
 * Company Candidacies Page Tests
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/test-utils';
import { CandidaciesPage } from '@/pages/company/CandidaciesPage';
import httpClient from '@/shared/api/httpClient';
import type { CompanyApplication } from '@/entities/application';
import { companyApplication, event, interview } from './fixtures/applications';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
const http = httpClient as unknown as Record<'get' | 'post' | 'patch' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const offer = { id: 'offer-1', title: 'Test Offer', type: 'PFE', start: null, end: null, createdAt: '2026-12-01T09:00:00Z' };

const renderPage = (applications: CompanyApplication[], query = '') => {
  http.get.mockResolvedValue({ data: { offer, applications } });
  return renderWithProviders(
    <Routes>
      <Route path="/company/candidacies/:id" element={<CandidaciesPage />} />
    </Routes>,
    { initialRoute: `/company/candidacies/offer-1${query}` }
  );
};

describe('CompanyCandidaciesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the offer and an empty state', async () => {
    renderPage([]);
    expect(await screen.findByRole('heading', { name: /test offer/i })).toBeTruthy();
    expect(screen.getByText(/no applications yet/i)).toBeTruthy();
    expect(http.get).toHaveBeenCalledWith('/api/applications/offer/offer-1');
  });

  it('tells the student when a new application is opened, once', async () => {
    const pending = companyApplication();
    http.post.mockResolvedValue({ data: { ...pending, status: 'reviewing' } });
    renderPage([pending]);
    fireEvent.click(await screen.findByRole('button', { name: /amira ben salah/i }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/applications/application-1/viewed'));
    expect(await screen.findByRole('button', { name: 'Shortlist' })).toBeTruthy();
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it('sends a decision with its message', async () => {
    const reviewing = companyApplication({ status: 'reviewing', events: [event('viewed', 'reviewing', -1)] });
    http.patch.mockResolvedValue({ data: { ...reviewing, status: 'shortlisted' } });
    renderPage([reviewing], '?a=application-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Shortlist' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(dialog.querySelector('textarea')!, { target: { value: 'Great portfolio' } });
    fireEvent.click([...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Shortlist')!);
    await waitFor(() =>
      expect(http.patch).toHaveBeenCalledWith('/api/applications/application-1/status', { status: 'shortlisted', message: 'Great portfolio' })
    );
    expect(http.post).not.toHaveBeenCalled();
  });

  it('asks for new times when the student declined', async () => {
    renderPage([
      companyApplication({
        status: 'interview',
        interviews: [interview({ status: 'declined' })],
        events: [event('interview_declined', 'interview', -1, { actor: 'student', message: 'Exams until Friday' })],
      }),
    ]);
    expect(await screen.findByText('Wants other times')).toBeTruthy();
  });
});
