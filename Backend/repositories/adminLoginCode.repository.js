const db = require("../db");

// An attacker who already knows the password gets 5 guesses per code, so this caps them at 100
// guesses a day out of 1,000,000 codes.
const MAX_CODES_PER_DAY = 20;

/** Store a new code and return its id, or null when too many were asked for. Earlier codes stop working. */
const create = async ({ adminId, codeHash, expiresAt }) =>
  db.withTransaction(async (client) => {
    await client.query("SELECT id FROM admins WHERE id = $1 FOR UPDATE", [adminId]);
    await client.query("DELETE FROM admin_login_codes WHERE created_at < now() - interval '24 hours'");
    const sent = await client.query("SELECT COUNT(*)::int AS count FROM admin_login_codes WHERE admin_id = $1", [adminId]);
    if (sent.rows[0].count >= MAX_CODES_PER_DAY) return null;
    await client.query("UPDATE admin_login_codes SET used_at = now() WHERE admin_id = $1 AND used_at IS NULL", [adminId]);
    const added = await client.query(
      "INSERT INTO admin_login_codes (admin_id, code_hash, expires_at) VALUES ($1,$2,$3) RETURNING id",
      [adminId, codeHash, expiresAt]
    );
    return added.rows[0].id;
  });

/** Count one guess before it is compared, so parallel guesses can't get more than `maxAttempts`. */
const takeAttempt = async (id, maxAttempts) => {
  const result = await db.query(
    `UPDATE admin_login_codes SET attempts = attempts + 1
      WHERE id = $1 AND used_at IS NULL AND expires_at > now() AND attempts < $2
      RETURNING id, admin_id, code_hash, created_at`,
    [id, maxAttempts]
  );
  return result.rows[0] || null;
};

/** False when the code was already used by a parallel request. */
const consume = async (id) => {
  const result = await db.query("UPDATE admin_login_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL", [id]);
  return result.rowCount > 0;
};

module.exports = { MAX_CODES_PER_DAY, consume, create, takeAttempt };
