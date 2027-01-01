import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import { LanguageSwitcher } from '@/shared/ui/LanguageSwitcher';
import enitLogo from '@/assets/img/ENIT.png';
import enitLogoWhite from '@/assets/img/ENIT-white.png';

const subscribeScroll = (onChange: () => void) => {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
};
const isScrolled = () => window.scrollY > 16;

interface VisitorHeaderProps {
  navItems: { path: string; label: string }[];
  /** The page opens with the blue hero, which runs under the header (76px high, see landing.css). */
  overHero: boolean;
}

/** Part of the blue hero while the page is at the top; a white bar from then on. */
export function VisitorHeader({ navItems, overHero }: VisitorHeaderProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useSyncExternalStore(subscribeScroll, isScrolled, () => false);
  const onBlue = overHero && !scrolled && !menuOpen;

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [menuOpen]);

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 border-b transition-colors duration-300',
          onBlue ? 'border-transparent text-white [&_:focus-visible]:outline-white' : 'border-line bg-surface text-logo-blue'
        )}
      >
        <div className="mx-auto flex h-[75px] max-w-[1200px] items-center gap-8 px-4 sm:px-6 lg:px-8">
          <Link to="/visitor/news" className="flex shrink-0 items-center gap-2.5">
            <img src={onBlue ? enitLogoWhite : enitLogo} alt="" className="h-10 w-10 object-contain" />
            <span className="text-lg font-semibold">ENIT Connect</span>
          </Link>

          <nav aria-label={t('visitor.nav.main')} className="hidden md:block">
            <ul className="flex items-center gap-7">
              {navItems.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      cn(
                        'block border-b-[3px] pb-1 pt-[7px] text-base font-medium transition-colors',
                        isActive ? 'border-logo-yellow' : 'border-transparent hover:border-current'
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ms-auto hidden items-center gap-2 md:flex">
            <LanguageSwitcher variant="menu" className={onBlue ? 'hover:bg-white/10' : 'hover:bg-canvas'} />
            <Link
              to="/login"
              className={cn('inline-flex h-10 items-center rounded-md px-3 text-sm font-medium', onBlue ? 'hover:bg-white/10' : 'hover:bg-canvas')}
            >
              {t('visitor.nav.signIn')}
            </Link>
            <Link
              to="/register"
              className={cn(
                'ms-1 inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium transition-colors',
                onBlue ? 'border-white hover:bg-white hover:text-logo-blue' : 'border-logo-blue bg-logo-blue text-white hover:bg-[#1b2ba6]'
              )}
            >
              {t('visitor.nav.createAccount')}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="-me-2 ms-auto rounded-md p-3 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="visitor-mobile-menu"
            aria-label={menuOpen ? t('visitor.nav.closeMenu') : t('visitor.nav.openMenu')}
          >
            {/* Two bars that rotate into an X. */}
            <span className="relative block h-4 w-5" aria-hidden="true">
              <span className={cn('menu-bar top-1', menuOpen && 'translate-y-[3px] rotate-45')} />
              <span className={cn('menu-bar bottom-1', menuOpen && '-translate-y-[3px] -rotate-45')} />
            </span>
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          id="visitor-mobile-menu"
          className="fixed inset-0 z-30 overflow-y-auto bg-surface/95 px-4 pb-8 pt-24 backdrop-blur-xl md:hidden"
          onClick={(event) => {
            // Close after following any link inside the menu.
            if ((event.target as HTMLElement).closest('a')) setMenuOpen(false);
          }}
        >
          <nav aria-label={t('visitor.nav.main')}>
            <ul className="space-y-2">
              {navItems.map((item, i) => (
                <li key={item.path} className="menu-item-in" style={{ animationDelay: `${i * 60}ms` }}>
                  <NavLink
                    to={item.path}
                    className={({ isActive }) =>
                      cn(
                        'block rounded-md px-3 py-2 text-2xl font-semibold',
                        isActive ? 'bg-canvas text-logo-blue' : 'text-body'
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
            <div className="menu-item-in mt-6 grid grid-cols-2 gap-2 border-t border-line pt-6" style={{ animationDelay: `${navItems.length * 60}ms` }}>
              <Link
                to="/login"
                className="inline-flex h-10 items-center justify-center rounded-md border border-neutral-300 text-sm font-medium text-logo-blue"
              >
                {t('visitor.nav.signIn')}
              </Link>
              <Link
                to="/register"
                className="inline-flex h-10 items-center justify-center rounded-md bg-logo-blue text-sm font-medium text-white"
              >
                {t('visitor.nav.createAccount')}
              </Link>
            </div>
            <div className="menu-item-in mt-3" style={{ animationDelay: `${(navItems.length + 1) * 60}ms` }}>
              <LanguageSwitcher className="w-full h-10" />
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
