/**
 * @vitest
 * Public top bar
 */
import { act } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, renderWithProviders, screen } from '@/test/test-utils';
import { VisitorHeader } from '@/widgets/navbars/VisitorHeader';

const scrollTo = (y: number) =>
  act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  });
const navItems = [{ path: '/visitor/news', label: 'Home' }];

describe('VisitorHeader', () => {
  afterEach(() => scrollTo(0));

  it('is part of the hero at the top and turns white on scroll', () => {
    renderWithProviders(<VisitorHeader navItems={navItems} overHero />);
    const bar = screen.getByRole('banner');
    expect(bar.className).not.toContain('bg-surface');
    scrollTo(200);
    expect(bar.className).toContain('bg-surface');
  });

  it('is white on pages without the hero, and behind the open menu', () => {
    const { unmount } = renderWithProviders(<VisitorHeader navItems={navItems} overHero={false} />);
    expect(screen.getByRole('banner').className).toContain('bg-surface');
    unmount();
    renderWithProviders(<VisitorHeader navItems={navItems} overHero />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('banner').className).toContain('bg-surface');
  });

  it('offers the languages in a menu', () => {
    renderWithProviders(<VisitorHeader navItems={navItems} overHero />);
    fireEvent.click(screen.getByRole('button', { name: /^Language: English/ }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['English', 'Français', 'العربية']);
  });
});
