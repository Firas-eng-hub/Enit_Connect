/**
 * @vitest
 * Visitor landing page
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, renderWithProviders, screen } from '@/test/test-utils';
import { LINE_COUNT, type Point } from '@/pages/visitor/landing/structure/kit';
import { MODEL_IDS, getModel } from '@/pages/visitor/landing/structure/models';
import { NewsPage } from '@/pages/visitor/NewsPage';
import httpClient from '@/shared/api/httpClient';

vi.mock('@/shared/api/httpClient', () => {
  const mock = { get: vi.fn() };
  return { default: mock, httpClient: mock };
});

describe('landing page', () => {
  beforeEach(() => {
    vi.mocked(httpClient.get).mockResolvedValue({ data: [] });
  });

  it('changes every section with the audience', async () => {
    renderWithProviders(<NewsPage />);
    expect(screen.getByRole('heading', { name: 'From ENIT to your first job' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Study and research abroad' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Companies' }));
    expect(screen.getByRole('heading', { name: 'From your offer to your next engineer' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Study and research abroad' })).toBeNull();
    screen.getAllByRole('link', { name: 'Create a company account' }).forEach((link) => {
      expect(link.getAttribute('href')).toBe('/register?type=company');
    });
    await screen.findByText(/no news/i);
  });

  it('shows the chosen discipline and can be paused', async () => {
    renderWithProviders(<NewsPage />);
    const hydraulics = screen.getByRole('button', { name: 'Hydraulics' });
    fireEvent.click(hydraulics);
    expect(hydraulics.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/water, and what it powers/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pause the animation' }));
    expect(screen.getByRole('button', { name: 'Play the animation' })).toBeTruthy();
    await screen.findByText(/no news/i);
  });

  it.each(MODEL_IDS)('the %s model is complete and stays in view', (id) => {
    const { lines, parts, move } = getModel(id);
    expect(lines).toHaveLength(LINE_COUNT * 6);
    for (const time of [0, 3.7, 60]) {
      for (let i = 0; i < LINE_COUNT * 2; i += 1) {
        const p: Point = [lines[i * 3], lines[i * 3 + 1], lines[i * 3 + 2]];
        move?.(parts[i >> 1], p, time);
        if (!(Math.hypot(...p) < 4.6)) throw new Error(`${id}: ${p} at ${time}`);
      }
    }
  });
});
