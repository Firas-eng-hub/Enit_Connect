import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { AUDIENCES, useSetAudience, useUnpublishResource, type AdminResource, type Audience } from '@/entities/document';
import { FileActions, FileLabel } from '@/features/file-preview';
import { formatDate, getApiErrorMessage } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/Button';
import { useConfirm } from '@/shared/ui/ConfirmProvider';
import { useToastHelpers } from '@/shared/ui/Toast';
import { UserText } from '@/shared/ui/UserText';

export function AdminResourceRow({ resource }: { resource: AdminResource }) {
  const { t } = useTranslation();
  const toast = useToastHelpers();
  const confirm = useConfirm();
  const setAudience = useSetAudience();
  const remove = useUnpublishResource();
  const { id, title } = resource;
  const audience = setAudience.isPending ? setAudience.variables.audience : resource.accessLevel;

  const onDelete = async () => {
    const agreed = await confirm({
      title: t('resources.deleteTitle', { title }),
      description: t('resources.deleteBody'),
      confirmLabel: t('documents.delete'),
    });
    if (!agreed) return;
    remove.mutate(id, { onError: (err) => toast.error(getApiErrorMessage(err, t('documents.deleteFailed'))) });
  };

  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center">
      <FileLabel file={resource} detail={formatDate(resource.createdAt)}>
        {resource.description && (
          <UserText as="p" className="mt-1 max-w-prose whitespace-pre-line break-words text-body">{resource.description}</UserText>
        )}
      </FileLabel>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={t('resources.audienceOf', { title })}
          value={audience}
          disabled={setAudience.isPending}
          onChange={(event) =>
            setAudience.mutate(
              { id, audience: event.target.value as Audience },
              {
                onSuccess: () => toast.success(t('resources.audienceSaved', { title })),
                onError: (err) => toast.error(getApiErrorMessage(err, t('resources.audienceFailed'))),
              }
            )
          }
          className="h-8 rounded-md border border-neutral-400 bg-surface px-2 text-sm text-ink hover:border-neutral-500"
        >
          {AUDIENCES.map((value) => <option key={value} value={value}>{t(`resources.audiences.${value}`)}</option>)}
        </select>
        <FileActions file={resource} />
        <Button size="sm" variant="ghost" className="text-danger-600 hover:bg-danger-50 hover:text-danger-700" onClick={onDelete} isLoading={remove.isPending} leftIcon={<Trash2 className="h-4 w-4" />} aria-label={t('documents.deleteNamed', { title })}>
          {t('documents.delete')}
        </Button>
      </div>
    </li>
  );
}
