import { useTranslation } from 'react-i18next';
import type { PageStatus } from '@/entities/program';
import { Badge } from '@/shared/ui/Badge';

const VARIANTS = { draft: 'neutral', published: 'success', changed: 'warning' } as const;

export function StatusBadge({ status }: { status: PageStatus }) {
  const { t } = useTranslation();
  return <Badge variant={VARIANTS[status]}>{t(`programEditor.status.${status}`)}</Badge>;
}
