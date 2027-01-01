/**
 * @vitest
 * Admin: messages from the contact form
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagesPage } from '@/pages/admin/MessagesPage';
import httpClient from '@/shared/api/httpClient';
import { fireEvent, renderWithProviders, screen, waitFor, within } from '@/test/test-utils';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});

const MESSAGES = [
  { id: 'a', name: 'Ana Trabelsi', email: 'ana@example.com', message: 'How do I join? Is 1+1 free?', date: '2026-12-01T10:00:00Z', read: false },
  { id: 'b', name: 'Sami', email: 'sami@example.com', message: 'Partnership', date: '2026-11-01T10:00:00Z', read: true },
  { id: 'c', name: 'Old One', email: 'old@example.com', message: 'Archived text', read: true, archived: true },
];
const open = async (data: unknown = MESSAGES) => {
  vi.mocked(httpClient.get).mockResolvedValue({ data });
  renderWithProviders(<MessagesPage />);
  await screen.findByRole('heading', { name: 'Contact messages' });
  await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument());
};
const names = () => screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label')?.replace('Select the message from ', ''));

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(httpClient.patch).mockResolvedValue({ data: {} });
    vi.mocked(httpClient.delete).mockResolvedValue({ data: {} });
  });

  it('shows only an explanation while there are no messages', async () => {
    await open([]);
    expect(screen.getByText('No messages yet')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).not.toBeInTheDocument();
  });

  it('splits the messages into inbox, unread and archived, and finds by text', async () => {
    await open();
    expect(names()).toEqual(['Ana Trabelsi', 'Sami']);
    fireEvent.click(screen.getByRole('button', { name: /^Archived/ }));
    expect(names()).toEqual(['Old One']);
    fireEvent.click(screen.getByRole('button', { name: 'Inbox' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'partner' } });
    expect(names()).toEqual(['Sami']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nothing like it' } });
    expect(screen.getByText('No message contains these words.')).toBeInTheDocument();
  });

  it('marks a message as read when it opens, and keeps it in the unread list', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Unread/ }));
    fireEvent.click(screen.getByText('How do I join? Is 1+1 free?'));
    await waitFor(() => expect(httpClient.patch).toHaveBeenCalledWith('/api/admin/message/bulk', { ids: ['a'], read: true }));
    expect(names()).toEqual(['Ana Trabelsi']);
    const reader = within(screen.getByRole('article'));
    const href = reader.getByRole('link', { name: 'Reply by email' }).getAttribute('href')!;
    expect(href).toMatch(/^mailto:ana%40example\.com\?/);
    expect(href).not.toContain('+');
    expect(decodeURIComponent(href)).toContain('Is 1+1 free?');
  });

  it('offers actions only while something is selected', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(screen.getByText('The inbox is empty.')).toBeInTheDocument());
    expect(httpClient.patch).toHaveBeenCalledWith('/api/admin/message/bulk', { ids: ['a', 'b'], archived: true });
  });

  it('asks before deleting, and keeps what could not be deleted', async () => {
    await open();
    vi.mocked(httpClient.delete).mockImplementation((url: string) => (url.endsWith('/b') ? Promise.reject(new Error('down')) : Promise.resolve({ data: {} })));
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(httpClient.delete).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText("Some messages weren't deleted. Try again.")).toBeInTheDocument();
    expect(names()).toEqual(['Sami']);
  });
});
