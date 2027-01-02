const db = require("../db");

// Email confirmation of new accounts. Table per account type; the type never comes from the request.
const TABLES = { student: "students", company: "companies" };
const RESEND_SECONDS = 60;

/**
 * What a confirmed email makes of a waiting account. A company that registered itself still
 * needs an admin (approved_at), a student doesn't.
 */
const CONFIRMED_STATUS = {
  student: "'Active'",
  company: "CASE WHEN approved_at IS NULL THEN 'Review' ELSE 'Active' END",
};

/**
 * Store a new code for an account that waits for its confirmation and return the account. Null
 * when there is none, or when the last code is less than a minute old. The time of the last code
 * follows from when it expires, because every code lives equally long.
 */
const renewCode = async (type, email, { code, expiresAt }) => {
  const result = await db.query(
    `UPDATE ${TABLES[type]}
        SET confirmation_code = $1, verification_expires_at = $2, verification_attempts = 0, updated_at = now()
      WHERE LOWER(email) = LOWER($3) AND status = 'Pending'
        AND (verification_expires_at IS NULL OR verification_expires_at <= $2::timestamptz - interval '${RESEND_SECONDS} seconds')
      RETURNING *`,
    [code, expiresAt, email]
  );
  return result.rows[0] || null;
};

/** Count one guess before it is compared, and return the account. Null when no code can be used. */
const takeAttempt = async (type, email, maxAttempts) => {
  const result = await db.query(
    `UPDATE ${TABLES[type]}
        SET verification_attempts = COALESCE(verification_attempts, 0) + 1
      WHERE LOWER(email) = LOWER($1) AND status = 'Pending' AND confirmation_code IS NOT NULL
        AND (verification_expires_at IS NULL OR verification_expires_at > now())
        AND COALESCE(verification_attempts, 0) < $2
      RETURNING *`,
    [email, maxAttempts]
  );
  return result.rows[0] || null;
};

/** The address is theirs. Returns the account, or null when a parallel request was faster. */
const confirm = async (type, id) => {
  const result = await db.query(
    `UPDATE ${TABLES[type]}
        SET status = ${CONFIRMED_STATUS[type]}, confirmation_code = NULL, verification_expires_at = NULL,
            verification_attempts = 0, updated_at = now()
      WHERE id = $1 AND status = 'Pending'
      RETURNING *`,
    [id]
  );
  return result.rows[0] || null;
};

module.exports = { CONFIRMED_STATUS, confirm, renewCode, takeAttempt };
