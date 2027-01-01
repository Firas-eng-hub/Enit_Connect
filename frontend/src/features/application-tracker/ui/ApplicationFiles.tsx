import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import type { CompanyApplication, StudentApplication } from '@/entities/application';
import { FileActions, FileLabel } from '@/features/file-preview';

/** The CV and portfolio sent with an application, for both sides. Nothing when there is neither. */
export function ApplicationFiles({ application }: { application: StudentApplication | CompanyApplication }) {
  const { t } = useTranslation();
  const { cv, portfolioUrl } = application;
  // Only web addresses become links, whatever is stored.
  const portfolio = portfolioUrl && /^https?:\/\//i.test(portfolioUrl) ? portfolioUrl : null;
  if (!cv && !portfolio) return null;
  return (
    <section aria-labelledby="files-title">
      <h3 id="files-title" className="text-lg">{t('applications.files.title')}</h3>
      {cv && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-line px-4 py-3">
          <FileLabel file={cv} />
          <div className="flex flex-wrap items-center gap-2">
            <FileActions file={cv} />
          </div>
        </div>
      )}
      {portfolio && (
        <p className="mt-3">
          <a
            href={portfolio}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1.5 font-medium text-ink underline decoration-neutral-300 underline-offset-4 hover:decoration-ink"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t('applications.files.portfolio')}</span>
            <bdi dir="ltr" className="truncate font-normal text-muted-foreground">{portfolio.replace(/^https?:\/\//i, '')}</bdi>
          </a>
        </p>
      )}
    </section>
  );
}
