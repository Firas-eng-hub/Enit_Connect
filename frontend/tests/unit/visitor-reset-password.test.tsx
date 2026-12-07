import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import httpClient from '@/shared/api/httpClient';
import { renderWithProviders, screen, waitFor } from '@/test/test-utils';
import { ResetPasswordPage } from '@/pages/visitor/ResetPasswordPage';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const post = (httpClient as unknown as { post: ReturnType<typeof vi.fn> }).post;

const TOKEN = 'ab'.repeat(32);
const GOOD_PASSWORD = 'NewPassw0rd!';

const renderPage = (route = `/reset-password#token=${TOKEN}`) =>
  renderWithProviders(<ResetPasswordPage />, { initialRoute: route });

const fillAndSubmit = async (user: ReturnType<typeof userEvent.setup>, password: string, confirm = password) => {
  await user.type(screen.getByLabelText('New password'), password);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Reset password' }));
};

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the form for a well-formed link and removes the token from the address bar', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(window.location.pathname).toBe('/reset-password');
    // Still usable after the fragment is gone.
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
  });

  it.each([
    ['no token', '/reset-password'],
    ['a malformed token', '/reset-password#token=nope'],
    ['a token in the query string instead of the fragment', `/reset-password?token=${TOKEN}`],
  ])('shows the invalid-link state for %s', (_label, route) => {
    renderPage(route);
    expect(screen.getByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('requires the two passwords to match', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, GOOD_PASSWORD, 'Different1!');

    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('enforces the same password rules as the server', async () => {
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, 'alllowercase1');

    expect(
      await screen.findByText('Add an uppercase letter, a lowercase letter, a number and a symbol (@$!%*?&).')
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('submits the token with the new password and confirms success', async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, GOOD_PASSWORD);

    expect(post).toHaveBeenCalledWith('/api/auth/reset-password', { token: TOKEN, password: GOOD_PASSWORD });
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('switches to the invalid-link state when the server rejects the token', async () => {
    post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'INVALID_RESET_TOKEN' } } });
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, GOOD_PASSWORD);

    expect(await screen.findByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument();
  });

  it("shows a generic error, never the reason, when the server rejects the password", async () => {
    post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'PASSWORD_REJECTED' } } });
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, GOOD_PASSWORD);

    expect(
      await screen.findByText("This password can't be used. Choose a different one and try again.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/current one/i)).not.toBeInTheDocument();
    // Still on the form: the link was not used up.
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
  });

  it('keeps the form and reports other failures', async () => {
    post.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user, GOOD_PASSWORD);

    expect(
      await screen.findByText("Something went wrong and we couldn't complete your request. Try again in a moment.")
    ).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
  });
});
