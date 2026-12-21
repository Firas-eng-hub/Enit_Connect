/**
 * @vitest
 * Student application tracker
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, renderWithProviders, screen, waitFor, within } from '@/test/test-utils';
import { ApplicationsPage } from '@/pages/student/ApplicationsPage';
import httpClient from '@/shared/api/httpClient';
import type { StudentApplication } from '@/entities/application';
import { application, event, interview } from './fixtures/applications';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
const http = httpClient as unknown as Record<'get' | 'post' | 'patch' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const invited = () =>
  application({
    id: 'invited',
    status: 'interview',
    interviews: [interview({ slots: [inDays(2), inDays(3)] })],
    events: [event('applied', 'pending', -10, { actor: 'student' }), event('interview_proposed', 'interview', -1)],
  });

const renderPage = (applications: StudentApplication[], query = '') => {
  http.get.mockResolvedValue({ data: applications });
  return renderWithProviders(<ApplicationsPage />, { initialRoute: `/user/applications${query}` });
};

describe('ApplicationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, '', '/user/applications');
  });

  it('explains the board to someone who never applied', async () => {
    renderPage([]);
    expect(await screen.findByText('Your first application starts a line here.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse offers' })).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    http.get.mockRejectedValue(new Error('offline'));
    renderWithProviders(<ApplicationsPage />);
    expect(await screen.findByText("Your applications couldn't be loaded.")).toBeTruthy();
  });

  it('leads with the interview that needs an answer and sends the chosen time', async () => {
    const data = invited();
    http.post.mockResolvedValue({
      data: { ...data, interviews: [{ ...data.interviews[0], status: 'confirmed', chosenSlot: data.interviews[0].slots[1] }] },
    });
    renderPage([application({ id: 'other' }), data]);
    expect(await screen.findByText('Vermeg is waiting for you to pick an interview time.')).toBeTruthy();

    const confirm = screen.getByRole('button', { name: 'Confirm this time' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(screen.getAllByRole('radio').at(-1)!);
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/api/applications/interviews/interview-1/respond', { slot: data.interviews[0].slots[1] })
    );
    expect(await screen.findByText('Interview with Vermeg')).toBeTruthy();
  });

  it('asks for other times with a reason', async () => {
    http.post.mockResolvedValue({ data: invited() });
    renderPage([invited()]);
    fireEvent.click(await screen.findByRole('button', { name: 'None of these work' }));
    fireEvent.change(screen.getByLabelText('When could you do it?'), { target: { value: 'Any morning' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask for other times' }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/api/applications/interviews/interview-1/respond', { message: 'Any morning' })
    );
  });

  it('withdraws only after a confirmation', async () => {
    const sent = application();
    http.post.mockResolvedValue({ data: { ...sent, status: 'withdrawn' } });
    renderPage([sent], '?a=application-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw application' }));
    expect(http.post).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog').catch(() => screen.getByRole('alertdialog'));
    fireEvent.click(within(dialog).getByRole('button', { name: /withdraw/i }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/applications/application-1/withdraw', { message: undefined }));
  });
});
