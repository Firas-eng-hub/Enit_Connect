const db = require("../db");
const { parseJson } = require("../utils/validation");

const listByRecipient = async (recipientType, recipientId, limit) => {
  const params = [recipientType, recipientId];
  let sql =
    "SELECT * FROM notifications WHERE recipient_type = $1 AND recipient_id = $2 ORDER BY created_at DESC NULLS LAST";
  if (limit) {
    params.push(limit);
    sql += " LIMIT $3";
  }
  const result = await db.query(sql, params);
  return result.rows;
};

const countUnread = async (recipientType, recipientId) => {
  const result = await db.query(
    "SELECT COUNT(*) AS count FROM notifications WHERE recipient_type = $1 AND recipient_id = $2 AND read = false",
    [recipientType, recipientId]
  );
  return Number(result.rows[0]?.count || 0);
};

const markRead = async (id, recipientType, recipientId) => {
  const result = await db.query(
    "UPDATE notifications SET read = true, updated_at = now() WHERE id = $1 AND recipient_type = $2 AND recipient_id = $3 RETURNING *",
    [id, recipientType, recipientId]
  );
  const row = result.rows[0] || null;
  if (!row) {
    return { updated: false, deleted: false };
  }

  const extra = parseJson(row.extra, {});
  const shouldDelete =
    extra?.autoDeleteOnRead === true ||
    extra?.category === "mail";

  if (shouldDelete) {
    await db.query(
      "DELETE FROM notifications WHERE id = $1 AND recipient_type = $2 AND recipient_id = $3",
      [id, recipientType, recipientId]
    );
  }

  return { updated: true, deleted: shouldDelete };
};

const markAllRead = async (recipientType, recipientId) => {
  const updated = await db.query(
    "UPDATE notifications SET read = true WHERE recipient_type = $1 AND recipient_id = $2",
    [recipientType, recipientId]
  );
  const deleted = await db.query(
    `DELETE FROM notifications
     WHERE recipient_type = $1
       AND recipient_id = $2
       AND (
         extra->>'category' = 'mail'
         OR extra->>'autoDeleteOnRead' = 'true'
       )`,
    [recipientType, recipientId]
  );
  return {
    updatedCount: updated.rowCount,
    deletedCount: deleted.rowCount,
  };
};

const deleteNotification = async (id, recipientType, recipientId) => {
  const result = await db.query(
    "DELETE FROM notifications WHERE id = $1 AND recipient_type = $2 AND recipient_id = $3",
    [id, recipientType, recipientId]
  );
  return result.rowCount > 0;
};

/** Live update for open tabs, and a push message for subscribed devices. Best effort. */
const deliver = (rows) => {
  const sseManager = require("../helpers/sse.manager");
  const push = require("../helpers/push");
  const { runInBackground } = require("../utils/background");
  for (const row of rows) sseManager.sendToUser(row.recipient_id, "notification", { id: row.id });
  runInBackground(push.deliver(rows));
};

/**
 * One statement however many people are notified. Old rows are pruned by the
 * notifications_limit_trigger (migration 020).
 */
const createMany = async (items) => {
  if (!items.length) return [];
  const rows = items.map((item) => ({
    recipient_id: item.recipientId,
    recipient_type: item.recipientType,
    title: item.title,
    message: item.message,
    type: item.type || "info",
    extra: item.extra || {},
  }));
  const result = await db.query(
    `INSERT INTO notifications (recipient_id, recipient_type, title, message, type, read, created_at, extra)
     SELECT recipient_id, recipient_type, title, message, type, false, now(), extra
     FROM jsonb_to_recordset($1::jsonb)
       AS item(recipient_id uuid, recipient_type text, title text, message text, type text, extra jsonb)
     RETURNING *`,
    [JSON.stringify(rows)]
  );
  deliver(result.rows);
  return result.rows;
};

const deleteAll = async (recipientType, recipientId) => {
  const result = await db.query(
    "DELETE FROM notifications WHERE recipient_type = $1 AND recipient_id = $2",
    [recipientType, recipientId]
  );
  return result.rowCount;
};

const createNotification = async (item) => (await createMany([item]))[0];

const mapNotificationRow = (row) => ({
  id: row.id,
  _id: row.id,
  title: row.title,
  message: row.message,
  type: row.type,
  read: row.read,
  createdAt: row.created_at,
  extra: parseJson(row.extra, {}),
});

module.exports = {
  listByRecipient,
  countUnread,
  markRead,
  markAllRead,
  deleteNotification,
  deleteAll,
  createNotification,
  createMany,
  mapNotificationRow,
};
