import { Link, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/lib/utils';
import { VisitorHeader } from '@/widgets/navbars/VisitorHeader';
import enitLogoWhite from '@/assets/img/ENIT-white.png';

const CONTACT_EMAIL = 'contact@enit.utm.tn';
const CONTACT_PHONE = '+216 71 874 700';

export function VisitorLayout() {
  const { t } = useTranslation();
  const isHome = useLocation().pathname === '/visitor/news';

  const navItems = [
    { path: '/visitor/news', label: t('visitor.nav.home') },
    { path: '/visitor/about', label: t('visitor.nav.about') },
  ];

  return (
    <div
      className={cn(
        'flex min-h-screen flex-col bg-canvas',
        // Blue behind the header and the hero, also while the page is loading.
        isHome && 'bg-[linear-gradient(theme(colors.logo.blue)_100svh,transparent_0)] bg-no-repeat'
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        {t('visitor.nav.skip')}
      </a>

      <VisitorHeader navItems={navItems} overHero={isHome} />

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-white/15 bg-logo-blue text-white/80">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <img src={enitLogoWhite} alt="" className="h-9 w-9 object-contain" />
              <span className="font-semibold text-white">ENIT Connect</span>
            </div>
            <p className="mt-3 text-sm max-w-xs">{t('visitor.footer.about')}</p>
          </div>

          <nav aria-label={t('visitor.footer.links')}>
            <h2 className="text-sm font-medium text-white">{t('visitor.footer.links')}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {navItems.map((item) => (
                <li key={item.path}>
                  <Link to={item.path} className="hover:text-white hover:underline underline-offset-2">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/login" className="hover:text-white hover:underline underline-offset-2">
                  {t('visitor.nav.signIn')}
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white hover:underline underline-offset-2">
                  {t('visitor.nav.createAccount')}
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <h2 className="text-sm font-medium text-white">{t('visitor.footer.contact')}</h2>
            <address className="mt-3 not-italic text-sm space-y-2">
              <p>
                {t('visitor.school')}
                <br />
                BP 37, Le Belvédère, 1002 Tunis
              </p>
              <p>
                <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white hover:underline underline-offset-2">
                  {CONTACT_EMAIL}
                </a>
              </p>
              <p>
                <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} dir="ltr" className="hover:text-white hover:underline underline-offset-2">
                  {CONTACT_PHONE}
                </a>
              </p>
            </address>
          </div>
        </div>
        <div className="border-t border-white/15">
          <p className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-white/75">
            {t('visitor.footer.rights', { year: new Date().getFullYear() })}
          </p>
        </div>
      </footer>
    </div>
  );
}
