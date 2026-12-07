const db = require("../db");

// user_type -> table. Interpolated into SQL, so it must stay a fixed allowlist.
const USER_TABLES = {
  Student: "students",
  Company: "companies",
  Admin: "admins",
};

const tableFor = (userType) => {
  const table = USER_TABLES[userType];
  if (!table) {
    throw new Error(`Unknown user type: ${userType}`);
  }
  return table;
};

// Issue a new reset token. Any earlier token for the same account is deleted
// first, so at most one reset link per account is ever valid.
const createToken = async ({ userId, userType, tokenHash, expiresAt }) => {
  tableFor(userType);
  return db.withTransaction(async (client) => {
    await client.query(
      "DELETE FROM password_reset_tokens WHERE user_id = $1 AND user_type = $2",
      [userId, userType]
    );
    const result = await client.query(
      `INSERT INTO password_reset_tokens (user_id, user_type, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, user_type, expires_at, created_at`,
      [userId, userType, tokenHash, expiresAt]
    );
    return result.rows[0];
  });
};

// The account behind a token that is still usable (unused, unexpired), without
// claiming it: lets the caller reject a request and leave the link valid.
const findValidToken = async (tokenHash) => {
  const result = await db.query(
    `SELECT user_id, user_type
       FROM password_reset_tokens
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [tokenHash]
  );
  return result.rows[0] || null;
};

// The account's current bcrypt hash, or null if it no longer exists.
const getPasswordHash = async (userId, userType) => {
  const result = await db.query(`SELECT password FROM ${tableFor(userType)} WHERE id = $1`, [userId]);
  return result.rows[0]?.password || null;
};

// Inside a transaction: store the new bcrypt hash, stamp password_changed_at
// (the auth middleware then rejects every access token issued before it),
// revoke every refresh token, and drop any outstanding reset links.
// Returns the new password_changed_at, or null if the account does not exist.
const applyNewPassword = async (client, { userId, userType, passwordHash }) => {
  const table = tableFor(userType);
  const updated = await client.query(
    `UPDATE ${table}
        SET password = $1,
            password_changed_at = now(),
            updated_at = now()
      WHERE id = $2
      RETURNING password_changed_at`,
    [passwordHash, userId]
  );
  if (updated.rowCount === 0) return null;

  await client.query("DELETE FROM refresh_tokens WHERE user_id = $1", [userId]);
  await client.query(
    "DELETE FROM password_reset_tokens WHERE user_id = $1 AND user_type = $2",
    [userId, userType]
  );
  return updated.rows[0].password_changed_at;
};

// Redeem a reset token and set the new password in one transaction. The
// conditional UPDATE claims the token, so two concurrent requests cannot both
// succeed. Returns { userId, userType } on success, or null if the token is
// invalid, expired, already used, or its account no longer exists.
const redeemToken = async ({ tokenHash, passwordHash }) => {
  return db.withTransaction(async (client) => {
    const claimed = await client.query(
      `UPDATE password_reset_tokens
          SET used_at = now()
        WHERE token_hash = $1
          AND used_at IS NULL
          AND expires_at > now()
        RETURNING user_id, user_type`,
      [tokenHash]
    );
    const token = claimed.rows[0];
    if (!token) return null;

    const changedAt = await applyNewPassword(client, {
      userId: token.user_id,
      userType: token.user_type,
      passwordHash,
    });
    if (!changedAt) return null;

    return { userId: token.user_id, userType: token.user_type };
  });
};

// Signed-in password change (the caller has already verified the current
// password). Returns the new password_changed_at, or null if no such account.
const changePassword = async ({ userId, userType, passwordHash }) =>
  db.withTransaction((client) => applyNewPassword(client, { userId, userType, passwordHash }));

// When the account's password last changed (reset or change), or null if never.
// Ids are UUIDs, so at most one table matches; each branch is a primary-key lookup.
const getPasswordChangedAt = async (userId) => {
  const result = await db.query(
    `SELECT password_changed_at FROM students  WHERE id = $1 AND password_changed_at IS NOT NULL
     UNION ALL
     SELECT password_changed_at FROM companies WHERE id = $1 AND password_changed_at IS NOT NULL
     UNION ALL
     SELECT password_changed_at FROM admins    WHERE id = $1 AND password_changed_at IS NOT NULL
     ORDER BY 1 DESC
     LIMIT 1`,
    [userId]
  );
  return result.rows[0]?.password_changed_at || null;
};

module.exports = {
  USER_TABLES,
  createToken,
  findValidToken,
  getPasswordHash,
  redeemToken,
  changePassword,
  getPasswordChangedAt,
};
