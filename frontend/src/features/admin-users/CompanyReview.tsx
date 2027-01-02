import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import httpClient from '@/shared/api/httpClient';
import { getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { useToastHelpers } from '@/shared/ui/Toast';

/** Approve or decline a company that registered itself. Declining deletes the account. */
export function CompanyReview({ companyId, name }: { companyId: string; name: string }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-users-browse'] });

  const approve = useMutation({
    mutationFn: () => httpClient.post(`/api/admin/company/${companyId}/approve`),
    onSuccess: () => {
      toast.success(t('search.approved', { name }));
      return refresh();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, t('search.approveFailed'))),
  });
  const decline = useMutation({
    mutationFn: () => httpClient.delete(`/api/admin/company/${companyId}`),
    onSuccess: () => {
      toast.success(t('search.declined', { name }));
      return refresh();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, t('search.declineFailed'))),
  });
  const isBusy = approve.isPending || decline.isPending;

  const askAndDecline = async () => {
    const sure = await confirm({
      title: t('search.declineTitle', { name }),
      description: t('search.declineBody'),
      confirmLabel: t('search.decline'),
      variant: 'danger',
    });
    if (sure) decline.mutate();
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => approve.mutate()} isLoading={approve.isPending} disabled={isBusy} aria-label={t('search.approveNamed', { name })}>
        {t('search.approve')}
      </Button>
      <Button size="sm" variant="secondary" onClick={askAndDecline} isLoading={decline.isPending} disabled={isBusy} aria-label={t('search.declineNamed', { name })}>
        {t('search.decline')}
      </Button>
    </div>
  );
}
