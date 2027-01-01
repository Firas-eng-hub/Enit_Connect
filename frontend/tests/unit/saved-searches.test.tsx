/**
 * @vitest
 * Saved offer searches with alerts, and the offer a notification leads to
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvancedOfferSearch } from '@/features/search/components/AdvancedOfferSearch';
import { OfferCard } from '@/features/offers/components';
import type { Offer } from '@/entities/offer/types';
import httpClient from '@/shared/api/httpClient';
import { fireEvent, renderWithProviders, screen, waitFor, within } from '@/test/test-utils';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const SAVED = { id: 's1', name: 'Robotics', filters: { q: 'robot', type: ['PFE'] }, notify: false };
const OFFER = { id: 'o1', _id: 'o1', title: 'Robot arm', type: 'Intership', content: 'text', companyId: 'c1', createdAt: '2026-12-01' };

describe('saved searches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(httpClient.get).mockImplementation((url: string) =>
      Promise.resolve({
        data: url.startsWith('/api/search/saved') ? [SAVED] : url === '/api/search/companies' ? [{ id: 'c1', name: 'Acme' }] : { offers: [OFFER], totalCount: 1 },
      })
    );
  });

  it('runs a saved search with its own filters, and links to the offer', async () => {
    renderWithProviders(<AdvancedOfferSearch />);
    fireEvent.click(await screen.findByRole('button', { name: 'Robotics' }));
    const link = await screen.findByRole('link', { name: /Robot arm/ });
    expect(link).toHaveAttribute('href', '/user/offers?offer=o1');
    expect(within(link).getByText('Internship')).toBeInTheDocument();
    expect(within(link).getByText('Acme')).toBeInTheDocument();
    const call = vi.mocked(httpClient.get).mock.calls.map(([url]) => url).find((url) => url.includes('advanced'));
    expect(call).toContain('q=robot');
    expect(call).toContain('type=PFE');
  });

  it('switches the alerts of a search', async () => {
    vi.mocked(httpClient.patch).mockResolvedValue({ data: { ...SAVED, notify: true } });
    renderWithProviders(<AdvancedOfferSearch />);
    fireEvent.click(await screen.findByRole('button', { name: 'Alerts off for Robotics. Turn on' }));
    expect(await screen.findByRole('button', { name: 'Alerts on for Robotics. Turn off' })).toHaveAttribute('aria-pressed', 'true');
    expect(httpClient.patch).toHaveBeenCalledWith('/api/search/saved/s1', { notify: true });
  });

  it('saves with alerts unless they are switched off', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ data: { ...SAVED, id: 's2', name: 'motor', notify: true } });
    renderWithProviders(<AdvancedOfferSearch />);
    fireEvent.change(screen.getByPlaceholderText(/Search offers/), { target: { value: 'motor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search Offers' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save Search' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByLabelText('Name')).toHaveValue('motor');
    expect(dialog.getByLabelText('Notify me about new offers')).toBeChecked();
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(httpClient.post).toHaveBeenCalled());
    const [, body] = vi.mocked(httpClient.post).mock.calls[0] as [string, { notify: boolean; filters: object }];
    expect(body).toMatchObject({ name: 'motor', notify: true, filters: { q: 'motor' } });
    expect(JSON.parse(JSON.stringify(body.filters))).not.toHaveProperty('limit');
  });
});

describe('OfferCard', () => {
  const offer = { _id: 'o1', title: 'Robot arm', content: 'text', type: 'PFE', companyid: 'c1' } as Offer;

  it('shows the last day to apply, and no button after it', () => {
    const { unmount } = renderWithProviders(<OfferCard offer={{ ...offer, applyBy: '2999-03-01' }} onApply={vi.fn()} />);
    expect(screen.getByText(/Apply by 1 Mar 2999/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
    unmount();
    renderWithProviders(<OfferCard offer={{ ...offer, applyBy: '2020-03-01' }} onApply={vi.fn()} />);
    expect(screen.getByText('Applications closed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });
});
