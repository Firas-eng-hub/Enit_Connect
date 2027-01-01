import i18next from 'i18next';
import { apiErrorCode } from '@/entities/application';
import { getApiErrorMessage } from '@/shared/lib/utils';

const KNOWN = ['too_many_files', 'storage_full'];

/** Why an upload was refused, in the user's language. */
export const uploadErrorMessage = (err: unknown) => {
  const code = apiErrorCode(err);
  if (code && KNOWN.includes(code)) return i18next.t(`documents.errors.${code}`);
  return getApiErrorMessage(err, i18next.t('documents.uploadFailed'));
};
