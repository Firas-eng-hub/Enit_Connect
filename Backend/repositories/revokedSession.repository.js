const db = require("../db");
const { ACCESS_TOKEN_SECONDS } = require("../utils/access-token");

/** End sessions now. The rows can go once the last access token of the session has expired. */
const revoke = async (sids) => {
  const known = [...new Set(sids.filter(Boolean))];
  if (!known.length) return;
  await db.query("DELETE FROM revoked_sessions WHERE expires_at < now()");
  await db.query(
    `INSERT INTO revoked_sessions (sid, expires_at)
     SELECT sid, $2 FROM unnest($1::text[]) AS sid
     ON CONFLICT (sid) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
    [known, new Date(Date.now() + ACCESS_TOKEN_SECONDS * 1000)]
  );
};

const isRevoked = async (sid) => {
  const result = await db.query("SELECT 1 FROM revoked_sessions WHERE sid = $1", [sid]);
  return result.rows.length > 0;
};

module.exports = { isRevoked, revoke };
