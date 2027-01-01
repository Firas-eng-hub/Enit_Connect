import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, User, FileText, Briefcase, Search, Mail, Building2, MessagesSquare, PenLine, Plane, Route, FolderOpen } from 'lucide-react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { Topbar } from '@/widgets/navbars/Topbar';
import { Sidebar, type SidebarSection } from '@/widgets/sidebars/Sidebar';

export function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { t } = useTranslation();
  const { user } = useAuth();

  const sidebarSections: SidebarSection[] = [
    {
      title: t('nav._main'),
      items: [
        { path: '/user/home', label: t('nav.home'), icon: Home },
        { path: '/user/profile', label: t('nav.profile'), icon: User },
      ],
    },
    {
      title: t('nav._career'),
      items: [
        { path: '/user/offers', label: t('nav.offers'), icon: Briefcase },
        { path: '/user/applications', label: t('nav.applications'), icon: Route },
        { path: '/user/companies', label: t('nav.companies'), icon: Building2 },
        { path: '/user/mentoring', label: t('nav.mentoring'), icon: MessagesSquare },
        { path: '/user/programs', label: t('nav.programs'), icon: Plane, matchNested: true },
        ...(user?.canEditPrograms ? [{ path: '/user/programs-editor', label: t('nav.editPrograms'), icon: PenLine }] : []),
        { path: '/user/search', label: t('nav.search'), icon: Search },
        { path: '/user/documents', label: t('nav.documents'), icon: FileText },
        { path: '/user/resources', label: t('nav.resources'), icon: FolderOpen },
        { path: '/user/mail', label: t('nav.mail'), icon: Mail },
      ],
    },
  ];

  return (
    <div className="dashboard-shell">
      <Topbar onMenuClick={() => setSidebarOpen(true)} />
      <Sidebar
        sections={sidebarSections}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main className="dashboard-main">
        <div className="dashboard-content">
          <div className="mx-auto max-w-[var(--content-max-width)]">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
