const db = require("../db");

const MAX_PER_ACCOUNT = 10;
// Allowlist: table names are never taken from input.
const ACCOUNT_TABLES = { student: "students", company: "companies", admin: "admins" };

const tableFor = (recipientType) => {
  if (!Object.prototype.hasOwnProperty.call(ACCOUNT_TABLES, recipientType)) {
    throw new Error(`Unsupported recipient type: ${recipientType}`);
  }
  return ACCOUNT_TABLES[recipientType];
};

/** A browser belongs to whoever signed in last, so the same endpoint changes owner. */
const save = async ({ recipientType, recipientId, endpoint, p256dh, auth }) => {
  await db.query(
    `INSERT INTO push_subscriptions (recipient_type, recipient_id, endpoint, p256dh, auth)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint) DO UPDATE
       SET recipient_type = EXCLUDED.recipient_type, recipient_id = EXCLUDED.recipient_id,
           p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, created_at = now()`,
    [recipientType, recipientId, endpoint, p256dh, auth]
  );
  await db.query(
    `DELETE FROM push_subscriptions WHERE id IN (
       SELECT id FROM push_subscriptions WHERE recipient_type = $1 AND recipient_id = $2
       ORDER BY created_at DESC OFFSET ${MAX_PER_ACCOUNT}
     )`,
    [recipientType, recipientId]
  );
};

const remove = async ({ recipientType, recipientId, endpoint }) => {
  const result = await db.query(
    "DELETE FROM push_subscriptions WHERE recipient_type = $1 AND recipient_id = $2 AND endpoint = $3",
    [recipientType, recipientId, endpoint]
  );
  return result.rowCount > 0;
};

const removeEndpoints = (endpoints) =>
  db.query("DELETE FROM push_subscriptions WHERE endpoint = ANY($1::text[])", [endpoints]);

// The account columns that decide whether a notification may be sent.
const select = (recipientType) => `
  SELECT p.id, p.recipient_id, p.endpoint, p.p256dh, p.auth, u.extra
    ${recipientType === "student" ? ", u.type, u.promotion" : ""}
  FROM push_subscriptions p
  JOIN ${tableFor(recipientType)} u ON u.id = p.recipient_id
  WHERE p.recipient_type = $1`;

const listForRecipients = async (recipientType, recipientIds) => {
  const result = await db.query(`${select(recipientType)} AND p.recipient_id = ANY($2::uuid[])`, [recipientType, recipientIds]);
  return result.rows;
};

/** One page of an audience, in id order; pass the last id to get the next page. */
const listPage = async (recipientType, afterId, limit) => {
  const active = recipientType === "admin" ? "" : "AND u.status = 'Active'";
  const result = await db.query(
    `${select(recipientType)} ${active} AND ($2::uuid IS NULL OR p.id > $2) ORDER BY p.id LIMIT $3`,
    [recipientType, afterId, limit]
  );
  return result.rows;
};

module.exports = { listForRecipients, listPage, remove, removeEndpoints, save };
