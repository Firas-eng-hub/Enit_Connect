// ENIT's engineering cycle lasts three years. A student whose promotion is not one of
// the last three academic years has finished, so the account is an alumni account.
// Administrators can override the result for a single account (PATCH /api/admin/student/:id/type).
const STUDY_YEARS = 3;
const ACADEMIC_YEAR_START_MONTH = 8; // September, zero-based

const currentAcademicYear = (now = new Date()) =>
  now.getMonth() >= ACADEMIC_YEAR_START_MONTH ? now.getFullYear() : now.getFullYear() - 1;

const accountTypeForPromotion = (promotion, now = new Date()) => {
  const match = /(?:19|20)\d{2}/.exec(String(promotion || ""));
  if (!match) return "Student";
  const oldestStudentPromotion = currentAcademicYear(now) - (STUDY_YEARS - 1);
  return Number(match[0]) < oldestStudentPromotion ? "Alumni" : "Student";
};

/** The last of the three years: the time to look for a job as well. */
const isFinalYear = (promotion, now = new Date()) => {
  const match = /(?:19|20)\d{2}/.exec(String(promotion || ""));
  return Boolean(match) && Number(match[0]) === currentAcademicYear(now) - (STUDY_YEARS - 1);
};

module.exports = { accountTypeForPromotion, currentAcademicYear, isFinalYear };
