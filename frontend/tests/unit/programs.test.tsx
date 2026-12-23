/**
 * Programs abroad: what students read, and what the editor sends.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/app/i18n';
import type { DraftPage, Program, RichDoc } from '@/entities/program';
import { contentDirection, isEmptyContent } from '@/entities/program';
import { PageEditor, ProgramTree } from '@/features/program-editor';
import { prepareFile } from '@/features/program-editor/lib/files';
import { normalizeLink } from '@/features/program-editor/lib/links';
import { ProgramArticle } from '@/features/programs';
import { ProgramsPage } from '@/pages/student/ProgramsPage';
import httpClient from '@/shared/api/httpClient';
import { ConfirmProvider } from '@/shared/ui/ConfirmProvider';
import { ToastProvider } from '@/shared/ui/Toast';
import { renderWithProviders } from '@/test/test-utils';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
const auth = vi.hoisted(() => ({ canEditPrograms: false }));
vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ user: auth }) }));
const http = httpClient as unknown as Record<'get' | 'post' | 'patch' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const text = (value: string, ...marks: { type: string; attrs?: Record<string, unknown> }[]) => ({ type: 'text', text: value, marks });
const doc = (...content: RichDoc[]): RichDoc => ({ type: 'doc', content });
const paragraph = (...content: RichDoc[]) => ({ type: 'paragraph', content });

const program: Program = {
  id: 'p1',
  name: 'DAAD',
  summary: 'Germany',
  color: '#14304D',
  cover: null,
  pages: [{ id: 'a', title: 'Your CV', publishedAt: '2026-12-01T10:00:00Z' }],
};
const draft: DraftPage = {
  id: 'a',
  programId: 'p1',
  title: 'Your CV',
  status: 'draft',
  updatedAt: '2026-12-01T10:00:00Z',
  publishedAt: null,
  content: doc(paragraph(text('One page '), text('only', { type: 'bold' }))),
};

/** The editor blocks navigation, which needs a data router. */
const renderEditor = () => {
  const router = createMemoryRouter(
    [
      { path: '/user/programs-editor', element: <PageEditor pageId="a" /> },
      { path: '/user/home', element: <p>Home page</p> },
    ],
    { initialEntries: ['/user/programs-editor?page=a'] }
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
  return router;
};

beforeAll(() => {
  // Node's Request refuses jsdom's AbortSignal, which the router passes when a navigation goes through.
  const NodeRequest = globalThis.Request;
  vi.stubGlobal(
    'Request',
    class extends NodeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input, { ...init, signal: undefined });
      }
    }
  );
  // jsdom has no layout; the editor asks for text positions when it scrolls to the cursor.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});
beforeEach(() => {
  vi.clearAllMocks();
  auth.canEditPrograms = false;
});

describe('topic text', () => {
  it('shows colours, boxes, tables, links and files', () => {
    renderWithProviders(
      <ProgramArticle
        title="Your papers"
        content={doc(
          { type: 'heading', attrs: { level: 2 }, content: [text('Before you apply')] },
          paragraph(
            text('Deadline', { type: 'textStyle', attrs: { color: '#B42318', backgroundColor: '#FFF1A8' } }),
            text('Official site', { type: 'link', attrs: { href: 'https://www.daad.de' } })
          ),
          { type: 'callout', attrs: { tone: 'warning' }, content: [paragraph(text('Allow three weeks'))] },
          { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [paragraph(text('Paper'))] }] }] },
          { type: 'attachment', attrs: { url: '/uploads/program-1.pdf', name: 'Checklist', size: 2048 } },
          { type: 'attachment', attrs: { url: '/uploads/program-2.docx', name: 'CV model', size: 2048 } }
        )}
      />
    );
    expect(screen.getByRole('heading', { name: 'Before you apply' })).toBeTruthy();
    expect(screen.getByText('Deadline')).toHaveStyle({ color: '#B42318', backgroundColor: '#FFF1A8' });
    const link = screen.getByRole('link', { name: 'Official site' });
    expect(link).toHaveAttribute('href', 'https://www.daad.de');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Allow three weeks').closest('.callout')).toHaveAttribute('data-tone', 'warning');
    expect(screen.getByRole('columnheader', { name: 'Paper' })).toBeTruthy();
    // Only a PDF can be read on the spot.
    expect(screen.getByRole('button', { name: 'Open Checklist' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open CV model' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Download CV model' })).toBeTruthy();
  });

  it('never makes a script link, and skips blocks it does not know', () => {
    renderWithProviders(
      <ProgramArticle
        title="x"
        content={doc(paragraph(text('Click', { type: 'link', attrs: { href: 'javascript:alert(1)' } })), {
          type: 'iframe',
          content: [paragraph(text('Hidden'))],
        })}
      />
    );
    expect(screen.getByText('Click')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText('Hidden')).toBeNull();
  });

  it('follows the language of the text', () => {
    expect(contentDirection(doc(paragraph(text('1. ')), paragraph(text('السيرة الذاتية CV'))))).toBe('rtl');
    expect(contentDirection(doc(paragraph(text('CV السيرة'))))).toBe('ltr');
    expect(contentDirection(doc())).toBe('ltr');
  });

  it('knows an empty topic from one with only a picture', () => {
    expect(isEmptyContent(doc(paragraph(), paragraph(text('  '))))).toBe(true);
    expect(isEmptyContent(doc({ type: 'image', attrs: { src: '/uploads/x.png' } }))).toBe(false);
  });
});

describe('ProgramsPage', () => {
  it('lists programs with their topics, without an edit link for students', async () => {
    http.get.mockResolvedValue({ data: [program] });
    renderWithProviders(<ProgramsPage />);
    expect(await screen.findByRole('link', { name: 'DAAD' })).toHaveAttribute('href', '/user/programs/p1');
    expect(screen.getByRole('link', { name: 'Your CV' })).toHaveAttribute('href', '/user/programs/p1/a');
    expect(screen.queryByRole('link', { name: 'Edit programs' })).toBeNull();
  });

  it('gives the editor a way to the editing page', async () => {
    auth.canEditPrograms = true;
    http.get.mockResolvedValue({ data: [program] });
    renderWithProviders(<ProgramsPage />);
    expect(await screen.findByRole('link', { name: 'Edit programs' })).toHaveAttribute('href', '/user/programs-editor');
  });

  it('explains an empty section', async () => {
    http.get.mockResolvedValue({ data: [] });
    renderWithProviders(<ProgramsPage />);
    expect(await screen.findByText('No guides yet')).toBeTruthy();
  });
});

describe('editor helpers', () => {
  it.each([
    ['www.daad.de', 'https://www.daad.de'],
    [' https://www.mitacs.ca/apply ', 'https://www.mitacs.ca/apply'],
    ['info@daad.de', 'mailto:info@daad.de'],
    ['tel:+21671000000', 'tel:+21671000000'],
    ['javascript:alert(1)', null],
    ['hello', null],
    ['two words.com', null],
    ['', null],
  ])('reads the address %j as %j', (typed, address) => {
    expect(normalizeLink(typed)).toBe(address);
  });

  it('accepts guides files, and gives a missing type', () => {
    const word = prepareFile(new File(['x'], 'cv.docx'), 'any');
    expect('file' in word && word.file.type).toContain('wordprocessingml');
    expect(prepareFile(new File(['x'], 'run.exe', { type: 'application/x-msdownload' }), 'any')).toHaveProperty('error');
    expect(prepareFile(new File(['x'], 'cv.pdf', { type: 'application/pdf' }), 'image')).toHaveProperty('error');
  });
});

describe('PageEditor', () => {
  it('previews, then publishes the text with its spaces', async () => {
    http.get.mockResolvedValue({ data: draft });
    http.put.mockResolvedValue({ data: { ...draft, title: 'CV and letter', status: 'published', publishedAt: draft.updatedAt } });
    renderEditor();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'CV and letter' } });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Preview' }));
    const article = screen.getByRole('article');
    expect(within(article).getByRole('heading', { name: 'CV and letter' })).toBeTruthy();
    expect(within(article).getByText('only').tagName).toBe('STRONG');

    fireEvent.click(screen.getByText('Publish'));
    expect(await screen.findByText('Published. Students can read it now.')).toBeTruthy();
    const [url, body] = http.put.mock.calls[0];
    expect(url).toBe('/api/programs/manage/pages/a');
    expect(body).toMatchObject({ title: 'CV and letter', publish: true });
    expect(JSON.parse(body.content).content[0].content[0].text).toBe('One page ');
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('refuses to publish without a title', async () => {
    http.get.mockResolvedValue({ data: draft });
    renderEditor();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: ' ' } });
    fireEvent.click(screen.getByText('Publish'));
    expect(await screen.findByText('Give this topic a title.')).toBeTruthy();
    expect(http.put).not.toHaveBeenCalled();
  });

  it('keeps unsaved writing when a save fails', async () => {
    http.get.mockResolvedValue({ data: draft });
    http.put.mockRejectedValue(new Error('offline'));
    renderEditor();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByText('Save draft'));
    expect(await screen.findByText("That wasn't saved. Check your connection and try again.")).toBeTruthy();
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    expect(screen.getByLabelText('Title')).toHaveValue('Changed');
  });

  it('asks before leaving unsaved writing', async () => {
    http.get.mockResolvedValue({ data: draft });
    const router = renderEditor();
    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Changed' } });

    await act(async () => void router.navigate('/user/home'));
    fireEvent.click(await screen.findByText('Keep editing'));
    await waitFor(() => expect(screen.queryByText('Leave without saving?')).toBeNull());
    expect(screen.getByLabelText('Title')).toHaveValue('Changed');

    await act(async () => void router.navigate('/user/home'));
    fireEvent.click(await screen.findByText('Leave'));
    expect(await screen.findByText('Home page')).toBeTruthy();
  });
});

describe('ProgramTree', () => {
  it('adds a topic and moves one', async () => {
    const pages = [
      { ...draft, id: 'a', title: 'First' },
      { ...draft, id: 'b', title: 'Second' },
    ];
    http.post.mockResolvedValue({ data: { ...draft, id: 'c' } });
    http.put.mockResolvedValue({ data: {} });
    renderWithProviders(<ProgramTree programs={[{ ...program, pages }]} activePageId="a" />);
    fireEvent.click(screen.getByRole('button', { name: 'Move "First" down' }));
    await waitFor(() => expect(http.put).toHaveBeenCalledWith('/api/programs/manage/programs/p1/pages/order', { ids: ['b', 'a'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a topic to DAAD' }));
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/programs/manage/programs/p1/pages', { title: 'New topic' }));
    await waitFor(() => expect(window.location.search).toBe('?page=c'));
  });
});
