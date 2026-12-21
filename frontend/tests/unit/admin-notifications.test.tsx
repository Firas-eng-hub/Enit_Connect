/**
 * @vitest
 * Admin Notifications Page Tests
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/test-utils';
import { NotificationsPage } from '@/pages/admin/NotificationsPage';
import httpClient from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => {
  const mock = {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  };
  return { default: mock, httpClient: mock };
});

const httpClientMock = httpClient as unknown as {
  get: ReturnType<typeof vi.fn>;
  post: ReturnType<typeof vi.fn>;
  patch: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
};

describe('AdminNotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    httpClientMock.get.mockResolvedValue({ data: [] });
  });

  it('should render notifications page without crashing', async () => {
    renderWithProviders(<NotificationsPage />);
    const heading = await screen.findByRole('heading', { name: /^notifications$/i });
    expect(heading).toBeTruthy();
  });

  it('should display page content', async () => {
    renderWithProviders(<NotificationsPage />);
    const heading = await screen.findByRole('heading', { name: /^notifications$/i });
    expect(heading).toBeTruthy();
  });

  it('should have page content', async () => {
    renderWithProviders(<NotificationsPage />);
    const emptyState = await screen.findByText(/no notifications/i);
    expect(emptyState).toBeTruthy();
  });

  it('translates events, opens their page and marks them read', async () => {
    httpClientMock.get.mockResolvedValue({
      data: [
        {
          id: 'n1', type: 'info', title: 'stored title', message: 'stored text', read: false,
          extra: { key: 'viewed', params: { company: 'Vermeg', offer: 'Backend' }, link: '/user/applications?a=1' },
        },
        { id: 'n2', type: 'info', title: 'Plain notice', message: 'Written by an admin', read: true, extra: { link: '//elsewhere.example' } },
      ],
    });
    httpClientMock.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<NotificationsPage />);
    const link = await screen.findByRole('link', { name: /your application was opened/i });
    expect(link.getAttribute('href')).toBe('/user/applications?a=1');
    expect(screen.getByText('Plain notice')).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    fireEvent.click(link);
    expect(httpClientMock.patch).toHaveBeenCalledWith('/api/admin/notifications/n1/read');
  });
});
