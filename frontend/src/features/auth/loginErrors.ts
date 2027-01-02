import type { TFunction } from 'i18next';

interface LoginError {
  response?: { status?: number; data?: { message?: string; code?: string } };
}

/** The server's short reason for a refused sign-in, such as "unverified". */
export const loginErrorCode = (err: unknown) => (err as LoginError | null)?.response?.data?.code;

const TEXTS: Record<string, string> = {
  unverified: 'auth.errors.unverified',
  waiting_for_approval: 'auth.errors.waitingForApproval',
  too_many_codes: 'auth.errors.tooManyCodes',
  invalid_code: 'auth.errors.invalidCode',
};

export const loginErrorText = (err: unknown, t: TFunction) => {
  const code = loginErrorCode(err);
  if (code && TEXTS[code]) return t(TEXTS[code]);
  const response = (err as LoginError | null)?.response;
  return response?.status === 429 ? t('auth.errors.tooManyAttempts') : t('auth.loginFailed');
};
