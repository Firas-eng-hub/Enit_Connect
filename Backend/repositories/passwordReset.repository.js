const db = require("../db");
const { CONFIRMED_STATUS } = require("./emailVerification.repository");

// Table per account type. Keys come from the validated request, never from raw input.
const ACCOUNT_TABLES = { student: "students", company: "companies", admin: "admins" };

const tableFor = (userType) => {
  if (!Object.prototype.hasOwnProperty.call(ACCOUNT_TABLES, userType)) {
    throw new Error("Unknown account type.");
  }
  return ACCOUNT_TABLES[userType];
};

/** How many codes were sent to this account in the last 24 hours, and when the last one was. */
const recentRequests = async (userType, userId) => {
  const result = await db.query(
    `SELECT COUNT(*) AS count, MAX(created_at) AS last_at
       FROM password_resets
      WHERE user_type = $1 AND user_id = $2 AND created_at > $3`,
    [userType, userId, new Date(Date.now() - 24 * 60 * 60 * 1000)]
  );
  const row = result.rows[0] || {};
  return { count: Number(row.count || 0), lastAt: row.last_at ? new Date(row.last_at) : null };
};

/**
 * What decides whether the account with this id, of any type, may use its session: its status and
 * its last password change. Null when there is none. Admins have no status, so they count as active.
 */
const findPasswordState = async (id) => {
  const result = await db.query(
    `SELECT 'student' AS user_type, status, password_changed_at FROM students WHERE id = $1
     UNION ALL SELECT 'company', status, password_changed_at FROM companies WHERE id = $1
     UNION ALL SELECT 'admin', 'Active', password_changed_at FROM admins WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] || null;
};

/** The account with this id, of any type, with what is needed to change its password. */
const findAccount = async (id) => {
  const result = await db.query(
    `SELECT 'student' AS user_type, id, email, password, firstname AS name FROM students WHERE id = $1
     UNION ALL SELECT 'company', id, email, password, name FROM companies WHERE id = $1
     UNION ALL SELECT 'admin', id, email, password, 'Administrator' FROM admins WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] || null;
};

// Sessions end, and so do notifications on devices: the next sign-in on a device brings them back.
const endSessions = async (client, userType, userId) => {
  await client.query("DELETE FROM refresh_tokens WHERE user_id = $1", [userId]);
  await client.query("DELETE FROM push_subscriptions WHERE recipient_type = $1 AND recipient_id = $2", [userType, userId]);
};

/** Store the new password, end every session and cancel reset codes that are still open. */
const changePassword = async ({ userType, userId, passwordHash }) =>
  db.withTransaction(async (client) => {
    await client.query(
      `UPDATE ${tableFor(userType)} SET password = $1, password_changed_at = now(), updated_at = now() WHERE id = $2`,
      [passwordHash, userId]
    );
    await client.query(
      "UPDATE password_resets SET used_at = now() WHERE user_type = $1 AND user_id = $2 AND used_at IS NULL",
      [userType, userId]
    );
    await endSessions(client, userType, userId);
  });

/** Store a new code. Earlier codes of the account stop working. */
const createCode = async ({ userType, userId, codeHash, expiresAt }) =>
  db.withTransaction(async (client) => {
    await client.query(
      "UPDATE password_resets SET used_at = now() WHERE user_type = $1 AND user_id = $2 AND used_at IS NULL",
      [userType, userId]
    );
    await client.query("DELETE FROM password_resets WHERE created_at < $1", [
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    ]);
    await client.query(
      "INSERT INTO password_resets (user_type, user_id, code_hash, expires_at) VALUES ($1,$2,$3,$4)",
      [userType, userId, codeHash, expiresAt]
    );
  });

/**
 * Count one guess against the current code and return its row, or null when there is no usable
 * code. The attempt is recorded before the comparison, in one statement, so parallel guesses
 * cannot get more than `maxAttempts` tries.
 */
const takeAttempt = async (userType, userId, maxAttempts) => {
  const result = await db.query(
    `UPDATE password_resets
        SET attempts = attempts + 1
      WHERE user_type = $1 AND user_id = $2 AND used_at IS NULL
        AND expires_at > now() AND attempts < $3
      RETURNING id, code_hash`,
    [userType, userId, maxAttempts]
  );
  return result.rows[0] || null;
};

/**
 * Use up the code, store the new password and end every session, all or nothing. Returns the
 * account's new status, or null when the code was already used by a parallel request.
 */
const consume = async ({ resetId, userType, userId, passwordHash }) =>
  db.withTransaction(async (client) => {
    const claimed = await client.query(
      "UPDATE password_resets SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id",
      [resetId]
    );
    if (!claimed.rows.length) return null;

    // The code proves the address is theirs, so it also counts as the first email confirmation.
    // Admin accounts have no such status.
    const isAdmin = userType === "admin";
    const confirm = isAdmin
      ? ""
      : `, status = CASE WHEN status = 'Pending' THEN ${CONFIRMED_STATUS[userType]} ELSE status END,
           confirmation_code = NULL, verification_expires_at = NULL, verification_attempts = 0`;
    const updated = await client.query(
      `UPDATE ${tableFor(userType)}
          SET password = $1, password_changed_at = now(), updated_at = now()${confirm}
        WHERE id = $2
        RETURNING ${isAdmin ? "'Active'" : "status"} AS status`,
      [passwordHash, userId]
    );
    await endSessions(client, userType, userId);
    return updated.rows[0]?.status || null;
  });

module.exports = { findAccount, findPasswordState, recentRequests, createCode, takeAttempt, consume, changePassword };
