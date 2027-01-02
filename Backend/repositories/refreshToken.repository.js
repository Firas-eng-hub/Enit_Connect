const db = require("../db");
const { createHash, randomBytes } = require("crypto");

// Only hashes are stored, so a leaked database doesn't hand out working sessions. The tokens are
// 40 random bytes, which is why a plain hash is enough.
const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");

/** `sid` is the session the token belongs to (utils/access-token.js). Returns the token itself. */
const createToken = async (userId, userType, sid) => {
  const token = randomBytes(40).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO refresh_tokens (
      token, user_id, user_type, expires_at, created_at, extra
    )
    VALUES ($1,$2,$3,$4,$5,$6)`,
    [hashToken(token), userId, userType, expiresAt, new Date(), JSON.stringify(sid ? { sid } : {})]
  );

  return token;
};

const findByToken = async (token) => {
  const result = await db.query("SELECT * FROM refresh_tokens WHERE token = $1", [hashToken(token)]);
  return result.rows[0] || null;
};

const deleteById = async (id) => {
  const result = await db.query("DELETE FROM refresh_tokens WHERE id = $1", [id]);
  return result.rowCount > 0;
};

/** Every token of one session, including the ones that were already replaced. */
const deleteBySession = async (userId, sid) => {
  const result = await db.query("DELETE FROM refresh_tokens WHERE user_id = $1 AND extra->>'sid' = $2", [userId, sid]);
  return result.rowCount;
};

// Atomically mark a token as rotated. Returns the row only for the first caller.
const markRotated = async (token) => {
  const result = await db.query(
    `UPDATE refresh_tokens
        SET extra = COALESCE(extra, '{}'::jsonb) || jsonb_build_object('rotated_at', now())
      WHERE token = $1 AND NOT (COALESCE(extra, '{}'::jsonb) ? 'rotated_at')
      RETURNING *`,
    [hashToken(token)]
  );
  return result.rows[0] || null;
};

/** Delete every refresh token of a user and return the sessions they belonged to. */
const deleteByUser = async (userId) => {
  const result = await db.query("DELETE FROM refresh_tokens WHERE user_id = $1 RETURNING extra->>'sid' AS sid", [userId]);
  return result.rows.map((row) => row.sid).filter(Boolean);
};

module.exports = {
  createToken,
  markRotated,
  deleteByUser,
  deleteBySession,
  findByToken,
  deleteById,
};
