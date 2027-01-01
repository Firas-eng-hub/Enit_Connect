/**
 * @vitest
 * How often the bell asks the server, and the notification settings
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationSettings, useUnreadCount } from '@/features/notifications';
import httpClient from '@/shared/api/httpClient';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/test-utils';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
vi.mock('@/hooks/useSSENotifications', () => ({ useSSENotifications: () => ({ connected: false }) }));

const MINUTE = 60_000;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const show = (state: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('useUnreadCount', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(httpClient.get).mockReset().mockResolvedValue({ data: { count: 3 } });
  });
  afterEach(() => {
    show('visible');
    vi.useRealTimers();
  });

  it('checks now and then while the tab is used, and stops when nobody is there', async () => {
    const { result } = renderHook(() => useUnreadCount('student'));
    await pass(0);
    expect(result.current).toBe(3);
    await pass(10 * MINUTE);
    expect(httpClient.get).toHaveBeenCalledTimes(6);
    await pass(60 * MINUTE);
    expect(httpClient.get).toHaveBeenCalledTimes(6);
    await act(async () => void window.dispatchEvent(new Event('pointermove')));
    expect(httpClient.get).toHaveBeenCalledTimes(7);
  });

  it('is silent in a hidden tab and checks on return', async () => {
    renderHook(() => useUnreadCount('student'));
    await pass(0);
    show('hidden');
    await pass(9 * MINUTE);
    expect(httpClient.get).toHaveBeenCalledTimes(1);
    await act(async () => show('visible'));
    expect(httpClient.get).toHaveBeenCalledTimes(2);
  });

  it('keeps the number when a check fails', async () => {
    const { result } = renderHook(() => useUnreadCount('student'));
    await pass(0);
    vi.mocked(httpClient.get).mockRejectedValueOnce(new Error('offline'));
    await pass(2 * MINUTE);
    expect(result.current).toBe(3);
  });
});

describe('NotificationSettings', () => {
  const notifications = { emailNotifications: true, topics: ['offer:PFE', 'offer:Job', 'news'], muted: ['offer:Job'] };

  it('switches one kind of announcement without touching the others', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ data: { notifications } });
    vi.mocked(httpClient.patch).mockResolvedValue({ data: { notifications: { ...notifications, muted: ['offer:Job', 'news'] } } });
    renderWithProviders(<NotificationSettings role="student" />);
    const news = await screen.findByRole('switch', { name: 'School news' });
    expect(news.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('switch', { name: 'New offers: Job' }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(news);
    await waitFor(() => expect(news.getAttribute('aria-checked')).toBe('false'));
    expect(httpClient.patch).toHaveBeenCalledWith('/api/auth/preferences', { muted: ['offer:Job', 'news'] });
  });

  it('says so when this browser cannot show notifications', async () => {
    vi.mocked(httpClient.get).mockResolvedValue({ data: { notifications } });
    renderWithProviders(<NotificationSettings role="student" />);
    expect(await screen.findByText('Not available in this browser.')).toBeTruthy();
  });
});
