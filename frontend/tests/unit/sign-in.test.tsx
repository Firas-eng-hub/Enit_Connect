import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import '@/app/i18n';
import { AuthProvider } from '@/features/auth/hooks/useAuth';
import { LoginPage } from '@/pages/visitor/LoginPage';
import { VerifyPage } from '@/pages/visitor/VerifyPage';
import httpClient from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

// Not renderWithProviders: it replaces useAuth, which is what this file tests.
const renderPage = (ui: ReactElement) => render(<BrowserRouter>{ui}</BrowserRouter>);
const http = httpClient as unknown as Record<'get' | 'post', ReturnType<typeof vi.fn>>;
const refusal = (status: number, code?: string) => ({ response: { status, data: { message: 'From the server', code } } });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('sign-in', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    http.get.mockResolvedValue({ data: { authenticated: false } });
  });

  const submit = (route = '/login') => {
    window.history.pushState({}, '', route);
    renderPage(<AuthProvider><LoginPage /></AuthProvider>);
    type('Email address', 'someone@example.com');
    type('Password', 'Right!Pass1');
    press('Sign in');
  };

  it('asks admins for the emailed code before it opens the session', async () => {
    http.post.mockResolvedValueOnce({ data: { codeRequired: true, challenge: 'c-1' } });
    submit('/admin/login');
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy();
    expect(localStorage.setItem).not.toHaveBeenCalled();

    press('Sign in');
    expect(await screen.findByText('Enter the 6-digit code from the email.')).toBeTruthy();
    expect(http.post).toHaveBeenCalledTimes(1);

    http.post.mockRejectedValueOnce(refusal(400, 'invalid_code'));
    type('Sign-in code', '111111');
    press('Sign in');
    expect(await screen.findByText(/wrong or has expired/)).toBeTruthy();

    http.post.mockResolvedValueOnce({ data: { id: 'a-1', name: 'Administrator', email: 'someone@example.com' } });
    type('Sign-in code', '222222');
    press('Sign in');
    await waitFor(() => expect(window.location.pathname).toBe('/admin/home'));
    expect(http.post).toHaveBeenLastCalledWith('/api/admin/login/verify', { challenge: 'c-1', code: '222222' });
    expect(localStorage.setItem).toHaveBeenCalledWith('admin_id', 'a-1');
  });

  it('offers to confirm the email only when that is the problem', async () => {
    http.post.mockRejectedValueOnce(refusal(401, 'unverified'));
    submit();
    const link = await screen.findByRole('link', { name: 'Verify now' });
    expect(link.getAttribute('href')).toBe('/verify?type=student&email=someone%40example.com');

    http.post.mockRejectedValueOnce(refusal(403, 'waiting_for_approval'));
    press('Sign in');
    expect(await screen.findByText(/still checking your company account/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Verify now' })).toBeNull();
  });

  it('tells a company that it has to wait after confirming its email', async () => {
    window.history.pushState({}, '', '/verify?type=company&email=hr%40example.com');
    http.post.mockResolvedValue({ data: { waitingForApproval: true } });
    renderPage(<VerifyPage />);
    type('Verification code', '123456');
    press('Confirm email');
    expect(await screen.findByText(/ENIT now checks your company account/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
  });
});
