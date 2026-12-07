import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/app/i18n';
import httpClient from '@/shared/api/httpClient';
import { AccountSettings } from '@/features/auth/ui/AccountSettings';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

vi.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    userType: 'company',
    user: { id: 'c1', email: 'hr@acme.tn', name: 'Acme' },
    isLoading: false,
    login: vi.fn(),
    logout: vi.fn(),
    checkAuth: vi.fn(),
    userName: 'Acme',
  }),
}));

const post = (httpClient as unknown as { post: ReturnType<typeof vi.fn> }).post;

const renderCard = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <AccountSettings />
    </I18nextProvider>
  );

const fill = async (
  user: ReturnType<typeof userEvent.setup>,
  opts: { current?: string; next?: string; confirm?: string } = {}
) => {
  const { current = 'OldPassw0rd!', next = 'NewPassw0rd!' } = opts;
  const confirm = opts.confirm ?? next;
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
};

describe('AccountSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the signed-in account's email, read-only", () => {
    renderCard();
    const email = screen.getByLabelText('Email address');
    expect(email).toHaveValue('hr@acme.tn');
    expect(email).toHaveAttribute('readonly');
  });

  it('changes the password and clears the form', async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderCard();
    await fill(user);

    expect(post).toHaveBeenCalledWith('/api/auth/change-password', {
      currentPassword: 'OldPassw0rd!',
      newPassword: 'NewPassw0rd!',
    });
    expect(await screen.findByText("Password changed. You've been signed out on your other devices.")).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('refuses the current password as the new one before calling the server', async () => {
    const user = userEvent.setup();
    renderCard();
    await fill(user, { current: 'SamePassw0rd!', next: 'SamePassw0rd!' });

    expect(await screen.findByText("Choose a password that's different from your current one.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('requires matching confirmation and the password rules', async () => {
    const user = userEvent.setup();
    renderCard();
    await fill(user, { next: 'weakpassword', confirm: 'different' });

    expect(
      await screen.findByText('Add an uppercase letter, a lowercase letter, a number and a symbol (@$!%*?&).')
    ).toBeInTheDocument();
    expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('marks the current-password field when the server rejects it', async () => {
    post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'INVALID_CURRENT_PASSWORD' } } });
    const user = userEvent.setup();
    renderCard();
    await fill(user);

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the reuse message when the server reports PASSWORD_REUSED', async () => {
    post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'PASSWORD_REUSED' } } });
    const user = userEvent.setup();
    renderCard();
    await fill(user);

    expect(await screen.findByText("Choose a password that's different from your current one.")).toBeInTheDocument();
  });

  it("emails a reset link to the account's own address", async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole('button', { name: 'Email me a reset link' }));

    expect(post).toHaveBeenCalledWith('/api/auth/forgot-password', { email: 'hr@acme.tn', type: 'company' });
    expect(await screen.findByText(/We sent a reset link to hr@acme\.tn/)).toBeInTheDocument();
  });
});
