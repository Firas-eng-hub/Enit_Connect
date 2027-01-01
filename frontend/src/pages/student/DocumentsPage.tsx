import { useTranslation } from 'react-i18next';
import { useMyDocuments } from '@/entities/document';
import { DocumentRow, StorageMeter, UploadArea } from '@/features/student-documents';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageState } from '@/shared/ui/PageState';

export function DocumentsPage() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useMyDocuments();
  return (
    <div>
      <PageHeader title={t('documents.title')} description={t('documents.subtitle')} />
      <PageState loading={isPending} error={isError ? t('documents.loadFailed') : null} onRetry={refetch}>
        {data && (
          <div className="space-y-6">
            <StorageMeter usage={data.usage} limits={data.limits} />
            <UploadArea
              limits={data.limits}
              full={data.usage.files >= data.limits.files || data.usage.bytes >= data.limits.bytes}
            />
            {data.items.length === 0 ? (
              <p className="text-body">{t('documents.empty')}</p>
            ) : (
              <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                {data.items.map((document) => (
                  <DocumentRow key={document.id} document={document} maxBytes={data.limits.fileBytes} />
                ))}
              </ul>
            )}
          </div>
        )}
      </PageState>
    </div>
  );
}
