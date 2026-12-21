import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { useToastHelpers } from '@/shared/ui/Toast';

type AccountType = 'Student' | 'Alumni';
interface UsersPage {
  data: { _id: string; type?: string }[];
}

/** Lets an administrator turn a student account into an alumni account, and back. */
export function AccountTypeSelect({ studentId, name, type }: { studentId: string; name: string; type?: string }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (next: AccountType) => httpClient.patch(`/api/admin/student/${studentId}/type`, { type: next }),
    onSuccess: (_, next) => {
      queryClient.setQueriesData<InfiniteData<UsersPage>>({ queryKey: ['admin-users-browse'] }, (list) =>
        list && {
          ...list,
          pages: list.pages.map((page) => ({
            ...page,
            data: page.data.map((user) => (user._id === studentId ? { ...user, type: next } : user)),
          })),
        }
      );
      toast.success(t(`search.typeChanged.${next}`, { name }));
    },
    onError: (err) => toast.error(getApiErrorMessage(err, t('search.typeFailed'))),
  });

  return (
    <select
      aria-label={t('search.accountType', { name })}
      value={change.isPending ? change.variables : type === 'Alumni' ? 'Alumni' : 'Student'}
      disabled={change.isPending}
      onChange={(event) => change.mutate(event.target.value as AccountType)}
      className="h-9 rounded-md border border-neutral-400 bg-surface px-2 text-sm text-ink hover:border-neutral-500 disabled:opacity-60"
    >
      <option value="Student">{t('pipeline.types.Student')}</option>
      <option value="Alumni">{t('pipeline.types.Alumni')}</option>
    </select>
  );
}
