import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Mentor } from '@/entities/mentoring';
import { resolvePictureSrc } from '@/shared/lib/media';
import { Avatar } from '@/shared/ui/Avatar';
import { describePerson, fullName } from '../lib';
import { UserText } from '@/shared/ui/UserText';

/** A mentor as students see them. Also used as the preview while editing one's own profile. */
export function MentorEntry({ mentor, action }: { mentor: Omit<Mentor, 'mine'>; action?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const name = fullName(mentor);
  const languages = mentor.languages.map((language) => t(`mentoring.languages.${language}`));
  return (
    <div className="p-5 sm:flex sm:gap-4 sm:p-6">
      <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
        <Avatar
          src={resolvePictureSrc(mentor.picture)}
          fallback={name}
          alt=""
          size="xl"
          className="h-12 w-12 shrink-0 text-base sm:h-16 sm:w-16 sm:text-lg"
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg">{name}</h3>
          <p className="text-sm text-muted-foreground">{describePerson(mentor, t)}</p>
          <UserText as="p" className="mt-3 max-w-prose break-words font-medium text-ink">{mentor.headline}</UserText>
          {mentor.bio && <UserText as="p" className="mt-1.5 max-w-prose whitespace-pre-line break-words text-body">{mentor.bio}</UserText>}
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t('mentoring.topicsLabel')}>
            {mentor.topics.map((topic) => (
              <li key={topic} className="rounded bg-canvas px-2 py-0.5 text-sm text-body">{t(`mentoring.topics.${topic}`)}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            {t('mentoring.speaks', {
              languages: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(languages),
            })}
          </p>
        </div>
      </div>
      {action && <div className="mt-4 shrink-0 ps-[3.75rem] sm:mt-0 sm:w-44 sm:ps-0 sm:text-end">{action}</div>}
    </div>
  );
}
