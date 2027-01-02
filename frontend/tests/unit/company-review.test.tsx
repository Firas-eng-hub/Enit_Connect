import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '@/test/test-utils';
import { RecipientPicker } from '@/features/mailbox/ui/RecipientPicker';
import type { ComposeState } from '@/features/mailbox/hooks/useCompose';
import { SearchPage } from '@/pages/admin/SearchPage';
import httpClient from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const http = httpClient as unknown as Record<'get' | 'post' | 'delete', ReturnType<typeof vi.fn>>;

describe('companies waiting for approval', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  });
  beforeEach(() => {
    vi.clearAllMocks();
    const company = { _id: 'c-1', resultType: 'company', name: 'Acme', email: 'hr@example.com', status: 'Review' };
    http.get.mockResolvedValue({ data: { data: [company], pagination: { total: 1, limit: 50, offset: 0, hasMore: false } } });
    http.post.mockResolvedValue({ data: {} });
    http.delete.mockResolvedValue({ data: {} });
    window.history.pushState({}, '', '/admin/search?show=waiting');
    renderWithProviders(<SearchPage />);
  });

  it('opens the waiting list from the notification and approves', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Approve Acme' }));
    expect(http.get.mock.calls[0][1].params.type).toBe('waiting');
    expect(await screen.findByText('Acme can sign in now.')).toBeTruthy();
    expect(http.post).toHaveBeenCalledWith('/api/admin/company/c-1/approve');
    await waitFor(() => expect(http.get).toHaveBeenCalledTimes(2));
  });

  it('declines only after a confirmation', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Decline Acme' }));
    const dialog = await screen.findByRole('dialog');
    expect(http.delete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(http.delete).toHaveBeenCalledWith('/api/admin/company/c-1'));
  });
});

describe('recipient picker', () => {
  const compose = (over: Partial<ComposeState>) =>
    ({
      recipientType: 'all', recipientQuery: '', recipientResults: [], recipientLoading: false,
      selectedRecipients: [], selectedKeys: new Set(), ...over,
    }) as unknown as ComposeState;

  it('asks students for two letters, and shows a detail instead of an address', () => {
    const { rerender } = renderWithProviders(<RecipientPicker compose={compose({})} userType="student" />);
    expect(screen.getByText(/Type at least 2 letters/)).toBeTruthy();
    const found = [{ id: 's-1', type: 'student' as const, name: 'Sarra', detail: 'GI, 2027' }];
    rerender(<RecipientPicker compose={compose({ recipientQuery: 'sa', recipientResults: found })} userType="student" />);
    expect(screen.getByText('GI, 2027')).toBeTruthy();
    expect(screen.queryByText(/Type at least 2 letters/)).toBeNull();
  });

  it('lets admins search by address', () => {
    renderWithProviders(<RecipientPicker compose={compose({})} userType="admin" />);
    expect(screen.getByLabelText('Search recipients by name or email')).toBeTruthy();
    expect(screen.getByText('No recipients found.')).toBeTruthy();
  });
});
