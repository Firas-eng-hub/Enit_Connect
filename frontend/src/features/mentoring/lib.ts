import type { TFunction } from 'i18next';
import { apiErrorCode } from '@/entities/application';
import type { PersonSummary } from '@/entities/mentoring';
import { getApiErrorMessage, joinParts } from '@/shared/lib/utils';

export const fullName = (person: Pick<PersonSummary, 'firstname' | 'lastname'>) =>
  `${person.firstname} ${person.lastname}`.trim();

/** "Works at Vermeg, class of 2019, Tunis" without the parts that are unknown. */
export const describePerson = (person: PersonSummary, t: TFunction) => {
  const text = joinParts([
    person.workAt && t('mentoring.worksAt', { company: person.workAt }),
    person.promotion && t('mentoring.classOf', { year: person.promotion }),
    person.city,
  ]);
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
};

export const mentoringError = (err: unknown, t: TFunction) => {
  const code = apiErrorCode(err);
  const fallback = t('mentoring.errors.failed');
  return code ? t(`mentoring.errors.${code}`, { defaultValue: fallback }) : getApiErrorMessage(err, fallback);
};
