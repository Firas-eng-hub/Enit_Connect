import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import httpClient from '@/shared/api/httpClient';
import { renderWithProviders, screen } from '@/test/test-utils';
import { ForgotPasswordPage } from '@/pages/visitor/ForgotPasswordPage';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const post = (httpClient as unknown as { post: ReturnType<typeof vi.fn> }).post;

const renderPage = (route = '/forgot-password') =>
  renderWithProviders(<ForgotPasswordPage />, { initialRoute: route });

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the request form', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('validates the email before sending anything', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Email address'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('sends the email and selected account type, then shows a neutral confirmation', async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByLabelText('Company'));
    await user.type(screen.getByLabelText('Email address'), 'hr@acme.tn');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(post).toHaveBeenCalledWith('/api/auth/forgot-password', { email: 'hr@acme.tn', type: 'company' });
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    // Must not claim the account exists: the server answers identically either way.
    expect(screen.getByRole('status')).toHaveTextContent('If an account of this type exists for hr@acme.tn');
  });

  it('preselects the account type passed from the sign-in page', async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderPage('/forgot-password?type=admin');

    expect(screen.getByLabelText('Admin')).toBeChecked();
    await user.type(screen.getByLabelText('Email address'), 'admin@enit.tn');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(post).toHaveBeenCalledWith('/api/auth/forgot-password', { email: 'admin@enit.tn', type: 'admin' });
  });

  it('explains rate limiting', async () => {
    post.mockRejectedValueOnce({ response: { status: 429, data: {} } });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Email address'), 'amira@enit.tn');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('Too many attempts. Wait a few minutes, then try again.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Check your email' })).not.toBeInTheDocument();
  });

  it('lets the user start over with a different email', async () => {
    post.mockResolvedValueOnce({ data: {} });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Email address'), 'amira@enit.tn');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    await user.click(await screen.findByRole('button', { name: 'Use a different email' }));

    expect(screen.getByLabelText('Email address')).toHaveValue('');
  });
});
