import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/hooks/useAuth';

/** Way from the student view to the editing page. Only the programs editor sees it. */
export function EditProgramsLink({ pageId }: { pageId?: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user?.canEditPrograms) return null;
  return (
    <Link
      to={`/user/programs-editor${pageId ? `?page=${pageId}` : ''}`}
      className="inline-flex h-9 items-center rounded-md border border-neutral-300 bg-surface px-4 text-sm font-medium text-ink hover:border-neutral-400 hover:bg-canvas"
    >
      {t('programs.edit')}
    </Link>
  );
}
