/**
 * @vitest
 * Settings of every account type: changing the password
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage as AdminSettings } from '@/pages/admin/SettingsPage';
import { SettingsPage as StudentSettings } from '@/pages/student/SettingsPage';
import httpClient from '@/shared/api/httpClient';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/test-utils';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const fill = (current: string, next: string) => {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } });
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
};

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(httpClient.get).mockResolvedValue({ data: { notifications: { emailNotifications: true, topics: [], muted: [] } } });
  });

  it('changes the password and empties the form', async () => {
    vi.mocked(httpClient.post).mockResolvedValue({ data: {} });
    renderWithProviders(<StudentSettings />);
    fill('Old!Pass1', 'Fresh!Pass9');
    expect(await screen.findByText('Password changed. Your other devices are signed out.')).toBeInTheDocument();
    expect(httpClient.post).toHaveBeenCalledWith('/api/auth/password/change', { current_password: 'Old!Pass1', password: 'Fresh!Pass9' });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('checks the new password before sending it', async () => {
    renderWithProviders(<StudentSettings />);
    fill('', 'short');
    expect(await screen.findByText('Enter your current password.')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(httpClient.post).not.toHaveBeenCalled();
  });

  it('says which field is wrong', async () => {
    vi.mocked(httpClient.post).mockRejectedValue({ response: { data: { code: 'wrong_password' } } });
    renderWithProviders(<StudentSettings />);
    fill('Nope!Pass1', 'Fresh!Pass9');
    expect(await screen.findByText("This isn't your current password.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Current password')).toHaveFocus());
  });

  it('has no control that does nothing', () => {
    renderWithProviders(<AdminSettings />);
    expect(screen.queryByText(/two-factor/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/visibility/i)).not.toBeInTheDocument();
    expect(document.querySelector('input[type=email]')).toBeNull();
  });
});
