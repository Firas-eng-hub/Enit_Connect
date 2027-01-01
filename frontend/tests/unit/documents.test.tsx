/**
 * @vitest
 * My documents, Resources, and the CV and portfolio of an application
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/test-utils';
import { ApplicationFiles } from '@/features/application-tracker';
import { ApplyModal } from '@/features/offers/components/ApplyModal';
import { parsePortfolioUrl } from '@/features/offers/lib/portfolio';
import { ResourcesPage as AdminResourcesPage } from '@/pages/admin/ResourcesPage';
import { ResourcesPage } from '@/pages/company/ResourcesPage';
import { DocumentsPage } from '@/pages/student/DocumentsPage';
import { downloadName } from '@/entities/document';
import type { Offer } from '@/entities/offer/types';
import httpClient from '@/shared/api/httpClient';
import { application } from './fixtures/applications';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() };
  return { default: mock, httpClient: mock };
});
const http = httpClient as unknown as Record<'get' | 'post' | 'patch' | 'put' | 'delete', ReturnType<typeof vi.fn>>;

const MB = 1024 * 1024;
const doc = (id: string, title: string, more = {}) => ({
  id, title, link: `/uploads/${id}.pdf`, extension: 'pdf', sizeBytes: 2048, createdAt: '2026-12-01T09:00:00Z', updatedAt: null, quarantined: false, ...more,
});
const library = (items = [doc('d1', 'Transcript.pdf'), doc('d2', 'My CV.pdf'), doc('d3', 'Photo.png', { extension: 'png' })], usage = {}) => ({
  items, usage: { files: items.length, bytes: 3 * MB, ...usage }, limits: { files: 10, bytes: 20 * MB, fileBytes: 5 * MB },
});
const answer = (routes: Record<string, unknown>) =>
  http.get.mockImplementation((url: string) =>
    url in routes ? Promise.resolve({ data: routes[url] }) : Promise.reject(new Error(`unexpected ${url}`))
  );
const pick = (container: ParentNode, file: File) =>
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('My documents', () => {
  it('lists the files with the space used', async () => {
    answer({ '/api/student/documents': library() });
    renderWithProviders(<DocumentsPage />);
    expect(await screen.findByText('My CV.pdf')).toBeTruthy();
    expect(screen.getByText(/3 of 10 files, 3\.0 MB of 20 MB/)).toBeTruthy();
  });

  it('refuses a file over the limit without sending it', async () => {
    answer({ '/api/student/documents': library() });
    const { container } = renderWithProviders(<DocumentsPage />);
    await screen.findByText('My CV.pdf');
    const big = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 6 * MB });
    pick(container, big);
    expect(await screen.findByText(/big\.pdf: .*5 MB/)).toBeTruthy();
    expect(http.post).not.toHaveBeenCalled();
  });

  it('explains a refusal from the server', async () => {
    answer({ '/api/student/documents': library() });
    http.post.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'storage_full' } } });
    const { container } = renderWithProviders(<DocumentsPage />);
    await screen.findByText('My CV.pdf');
    pick(container, new File(['x'], 'cv.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(/isn't enough space left/i)).toBeTruthy();
  });

  it('stops uploads when the space is full', async () => {
    answer({ '/api/student/documents': library(undefined, { files: 10 }) });
    const { container } = renderWithProviders(<DocumentsPage />);
    expect(await screen.findByText(/your space is full/i)).toBeTruthy();
    expect(container.querySelector<HTMLInputElement>('input[type=file]')!.disabled).toBe(true);
  });

  it('asks before deleting', async () => {
    answer({ '/api/student/documents': library() });
    http.delete.mockResolvedValue({});
    renderWithProviders(<DocumentsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete My CV.pdf' }));
    const dialog = await screen.findByRole('dialog');
    expect(http.delete).not.toHaveBeenCalled();
    fireEvent.click([...dialog.querySelectorAll('button')].find((button) => button.textContent === 'Delete')!);
    await waitFor(() => expect(http.delete).toHaveBeenCalledWith('/api/student/documents/d2'));
  });
});

describe('Applying with a CV and portfolio', () => {
  const offer = { _id: 'offer-1', title: 'Backend internship' } as Offer;
  const open = async () => {
    answer({ '/api/student/documents': library(), '/api/applications': [application({ portfolioUrl: 'https://old.example.com/' })] });
    http.post.mockResolvedValue({ data: { applicationId: 'a1' } });
    renderWithProviders(<ApplyModal isOpen onClose={() => {}} offer={offer} />);
    const select = (await screen.findByLabelText('CV (optional)')) as HTMLSelectElement;
    await waitFor(() => expect((screen.getByLabelText(/portfolio link/i) as HTMLInputElement).value).toBe('https://old.example.com/'));
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Hello' } });
    return select;
  };
  const submit = () => fireEvent.submit(document.querySelector('form')!);

  it('suggests the CV and the last portfolio, and sends them', async () => {
    const select = await open();
    expect(select.value).toBe('d2');
    expect([...select.options].map((option) => option.text)).toEqual(['No CV', 'Transcript.pdf', 'My CV.pdf']);
    submit();
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/api/student/apply/offer-1', { body: 'Hello', cvId: 'd2', portfolioUrl: 'https://old.example.com/' })
    );
  });

  it('lets the student send neither', async () => {
    const select = await open();
    fireEvent.change(select, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/portfolio link/i), { target: { value: '' } });
    submit();
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/api/student/apply/offer-1', { body: 'Hello', cvId: undefined, portfolioUrl: undefined })
    );
  });

  it('refuses an address that is not a web page', async () => {
    await open();
    fireEvent.change(screen.getByLabelText(/portfolio link/i), { target: { value: 'javascript:alert(1)' } });
    submit();
    expect(await screen.findByText(/enter a web address/i)).toBeTruthy();
    expect(http.post).not.toHaveBeenCalled();
  });

  it('completes and checks addresses', () => {
    expect(parsePortfolioUrl('  ')).toBe('');
    expect(parsePortfolioUrl('amine.dev/work')).toBe('https://amine.dev/work');
    expect(parsePortfolioUrl('http://amine.dev')).toBe('http://amine.dev/');
    ['my portfolio', 'portfolio', 'ftp://amine.dev', 'data:text/html,x'].forEach((text) => expect(parsePortfolioUrl(text)).toBeNull());
  });

  it('shows what was sent, and never links to an unsafe address', () => {
    const cv = { title: 'My CV', link: '/uploads/d2.pdf', extension: 'pdf', sizeBytes: 2048 };
    renderWithProviders(<ApplicationFiles application={application({ cv, portfolioUrl: 'javascript:alert(1)' })} />);
    expect(screen.getByRole('link', { name: 'Download My CV' }).getAttribute('download')).toBe('My CV.pdf');
    expect(screen.queryByText('Portfolio')).toBeNull();
  });
});

describe('Resources', () => {
  const resource = { ...doc('r1', 'Internship agreement'), description: 'Sign two copies' };

  it('shows companies the files published for them, read only', async () => {
    answer({ '/api/company/resources': [resource] });
    renderWithProviders(<ResourcesPage />);
    expect(await screen.findByText('Sign two copies')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();
  });

  it('lets an admin change who sees a file', async () => {
    answer({ '/api/admin/documents': [{ ...resource, accessLevel: 'students' }] });
    http.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<AdminResourcesPage />);
    fireEvent.change(await screen.findByLabelText('Who can see Internship agreement'), { target: { value: 'everyone' } });
    await waitFor(() => expect(http.patch).toHaveBeenCalledWith('/api/admin/documents/r1', { accessLevel: 'everyone' }));
  });
});

it('names downloads after the title', () => {
  expect(downloadName({ title: 'CV.PDF', link: '/uploads/a.pdf' })).toBe('CV.PDF');
  expect(downloadName({ title: 'CV', link: '/uploads/a.docx' })).toBe('CV.docx');
});
