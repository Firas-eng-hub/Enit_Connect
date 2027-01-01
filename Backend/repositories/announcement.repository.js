const db = require("../db");

const KEEP_DAYS = 90;
const SHOW_DAYS = 60;
const LIST_LIMIT = 30;

/**
 * What one reader can see: their audience, since they joined, without muted topics or
 * announcements they removed. `reader` is { type, id, joinedAt, muted }.
 */
const VISIBLE = `
  FROM announcements a
  LEFT JOIN announcement_receipts r ON r.announcement_id = a.id AND r.recipient_id = $2
  WHERE a.audience = $1
    AND a.created_at > GREATEST($3::timestamptz, now() - interval '${SHOW_DAYS} days')
    AND NOT (a.topic = ANY($4::text[]))
    AND r.dismissed IS NOT TRUE`;
const readerParams = ({ type, id, joinedAt, muted }) => [type, id, joinedAt || null, muted || []];

const publish = async ({ audience, topic, title, message, type = "info", extra = {} }) => {
  const result = await db.query(
    `INSERT INTO announcements (audience, topic, title, message, type, extra)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [audience, topic, title, message, type, JSON.stringify(extra)]
  );
  await db.query(`DELETE FROM announcements WHERE created_at < now() - interval '${KEEP_DAYS} days'`);
  return result.rows[0];
};

/** Hide an announcement from people who already got a personal notification about the same thing. */
const hideFrom = (id, recipientIds) =>
  db.query(
    `INSERT INTO announcement_receipts (announcement_id, recipient_id, dismissed)
     SELECT $1, unnest($2::uuid[]), true ON CONFLICT DO NOTHING`,
    [id, recipientIds]
  );

const listFor = async (reader) => {
  const result = await db.query(
    `SELECT a.id, a.title, a.message, a.type, a.extra, a.created_at, r.read_at IS NOT NULL AS read
     ${VISIBLE}
     ORDER BY a.created_at DESC LIMIT ${LIST_LIMIT}`,
    readerParams(reader)
  );
  return result.rows;
};

const countUnread = async (reader) => {
  const result = await db.query(`SELECT COUNT(*) AS count ${VISIBLE} AND r.read_at IS NULL`, readerParams(reader));
  return Number(result.rows[0]?.count || 0);
};

/** Reads (or removes) one announcement, or all of them when no id is given. */
const settle = async (reader, { id = null, dismissed = false } = {}) => {
  const result = await db.query(
    `INSERT INTO announcement_receipts (announcement_id, recipient_id, dismissed)
     SELECT a.id, $2, $5 ${VISIBLE} AND ($6::uuid IS NULL OR a.id = $6)
     ON CONFLICT (recipient_id, announcement_id)
     DO UPDATE SET dismissed = announcement_receipts.dismissed OR EXCLUDED.dismissed`,
    [...readerParams(reader), dismissed, id]
  );
  return result.rowCount;
};

module.exports = { countUnread, hideFrom, listFor, publish, settle };
