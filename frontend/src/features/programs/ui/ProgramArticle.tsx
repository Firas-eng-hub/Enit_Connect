import { useTranslation } from 'react-i18next';
import { textDirection, type RichDoc } from '@/entities/program';
import { formatDate } from '@/shared/lib/utils';
import { RichContent } from './RichContent';

interface ProgramArticleProps {
  title: string;
  content: RichDoc;
  publishedAt?: string | null;
}

/** One topic as students read it. The editor's preview shows this same component. */
export function ProgramArticle({ title, content, publishedAt }: ProgramArticleProps) {
  const { t } = useTranslation();
  return (
    <article className="rounded-lg border border-line bg-surface px-5 py-6 sm:px-8 sm:py-8">
      <header className="mb-6" dir={textDirection(title)}>
        <h2 className="break-words text-2xl md:text-3xl">{title}</h2>
        {publishedAt && (
          <p className="mt-1.5 text-sm text-muted-foreground">{t('programs.updated', { date: formatDate(publishedAt) })}</p>
        )}
      </header>
      <RichContent content={content} />
    </article>
  );
}
