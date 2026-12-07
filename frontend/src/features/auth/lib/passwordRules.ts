import { z } from 'zod';
import type { TFunction } from 'i18next';

// Mirrors the server's Joi passwordSchema (Backend/middlewares/validation.js).
export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/;

/** Zod rule for a new password, with localized messages. */
export const newPasswordField = (t: TFunction) =>
  z
    .string()
    .min(8, t('passwordReset.v.passwordLength'))
    .max(128, t('passwordReset.v.passwordMax'))
    .regex(PASSWORD_RULE, t('passwordReset.v.passwordRules'));

/** Pull the status and error code out of an axios-style error. */
export function getApiError(err: unknown): { status?: number; code?: string } {
  if (err && typeof err === 'object') {
    const response = (err as { response?: { status?: number; data?: { code?: string } } }).response;
    return { status: response?.status, code: response?.data?.code };
  }
  return {};
}
