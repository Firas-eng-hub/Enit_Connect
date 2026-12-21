// Mirrors Backend/utils/account-type.js, which decides. This copy only tells people what to expect.
const STUDY_YEARS = 3;
const SEPTEMBER = 8;

/** Someone whose promotion is older than the last three academic years registers as an alum. */
export function accountTypeForPromotion(promotion: string | undefined, now = new Date()): 'Student' | 'Alumni' {
  const year = Number(/(?:19|20)\d{2}/.exec(promotion ?? '')?.[0]);
  if (!year) return 'Student';
  const academicYear = now.getMonth() >= SEPTEMBER ? now.getFullYear() : now.getFullYear() - 1;
  return year < academicYear - (STUDY_YEARS - 1) ? 'Alumni' : 'Student';
}
