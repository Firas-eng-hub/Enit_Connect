/**
 * @vitest
 * Password reset
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/test-utils';
import { ForgotPasswordPage } from '@/pages/visitor/ForgotPasswordPage';
import httpClient from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
const http = httpClient as unknown as Record<'get' | 'post' | 'patch' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));
const fillReset = (code: string, password = 'NewPass1!') => {
  fireEvent.change(screen.getByLabelText('Code from the email'), { target: { value: code } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
};

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    http.post.mockResolvedValue({ data: {} });
    window.history.pushState({}, '', '/forgot-password');
  });

  it('asks for a code, then opens an empty code field', async () => {
    renderWithProviders(<ForgotPasswordPage />, { initialRoute: '/forgot-password?type=company' });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'hr@example.com' } });
    fireEvent.click(document.querySelector('button[type=submit]')!);
    const code = (await screen.findByLabelText('Code from the email', {}, { timeout: 5000 })) as HTMLInputElement;
    expect(code.value).toBe('');
    expect(http.post).toHaveBeenCalledWith('/api/auth/password/forgot', { email: 'hr@example.com', userType: 'company' });
    expect((screen.getByRole('button', { name: /new code in \d+ s/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('opens on the second step from the link in the email', () => {
    renderWithProviders(<ForgotPasswordPage />, { initialRoute: '/forgot-password?type=student&email=a@example.com&step=code' });
    expect(screen.getByText('a@example.com')).toBeTruthy();
  });

  it('checks the code and the password before sending', async () => {
    renderWithProviders(<ForgotPasswordPage />, { initialRoute: '/forgot-password?email=a@example.com&step=code' });
    fillReset('12', 'weak');
    save();
    await waitFor(() => expect(screen.getByLabelText('Code from the email').getAttribute('aria-invalid')).toBe('true'));
    expect(http.post).not.toHaveBeenCalled();
  });

  it('points at the code when it is wrong, and finishes when it is right', async () => {
    renderWithProviders(<ForgotPasswordPage />, { initialRoute: '/forgot-password?email=a@example.com&step=code' });
    http.post.mockRejectedValueOnce({ response: { status: 400, data: { code: 'invalid_code' } } });
    fillReset('000000');
    save();
    await waitFor(() => expect(screen.getByLabelText('Code from the email').getAttribute('aria-invalid')).toBe('true'));
    fillReset('123456');
    save();
    const link = await screen.findByRole('link', { name: 'Sign in' });
    expect(link.getAttribute('href')).toBe('/login');
    expect(http.post).toHaveBeenLastCalledWith('/api/auth/password/reset', {
      code: '123456', password: 'NewPass1!', email: 'a@example.com', userType: 'student',
    });
  });
});
