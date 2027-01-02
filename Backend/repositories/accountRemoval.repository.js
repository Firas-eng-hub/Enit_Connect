const db = require("../db");
const documentVersionRepository = require("./documentVersion.repository");

// Everything an account leaves behind. Most tables point to accounts of any type, so they have no
// foreign key that would clean up by itself.

const PICTURES = { student: ["students", "picture"], company: ["companies", "logo"] };

const removeShared = async (client, type, id) => {
  const owned = [type, id];
  await client.query("DELETE FROM push_subscriptions WHERE recipient_type = $1 AND recipient_id = $2", owned);
  await client.query("DELETE FROM notifications WHERE recipient_type = $1 AND recipient_id = $2", owned);
  await client.query("DELETE FROM saved_searches WHERE user_type = $1 AND user_id = $2", owned);
  await client.query("DELETE FROM password_resets WHERE user_type = $1 AND user_id = $2", owned);
  await client.query("DELETE FROM mail_user_policies WHERE user_type = $1 AND user_id = $2", owned);
  await client.query("DELETE FROM announcement_receipts WHERE recipient_id = $1", [id]);
  await client.query("DELETE FROM sent_reminders WHERE recipient_id = $1", [id]);

  // Messages stay for the people who got them. The ones nobody else has go too.
  await client.query("DELETE FROM mailbox_items WHERE owner_type = $1 AND owner_id = $2", owned);
  await client.query(
    `DELETE FROM mail_messages m
      WHERE m.sender_type = $1 AND m.sender_id = $2
        AND NOT EXISTS (SELECT 1 FROM mailbox_items i WHERE i.message_id = m.id)`,
    owned
  );
  const sessions = await client.query(
    "DELETE FROM refresh_tokens WHERE user_id = $1 RETURNING extra->>'sid' AS sid",
    [id]
  );
  return sessions.rows.map((row) => row.sid).filter(Boolean);
};

/** Documents, and what was sent out of them: messages and applications lose the file and the contact details. */
const removeStudentFiles = async (client, id) => {
  const links = [];
  const documents = await client.query(
    "SELECT id, link, thumbnail_url FROM documents WHERE creator_id = $1 AND creator_type = 'student'",
    [id]
  );
  for (const document of documents.rows) {
    links.push(document.link, document.thumbnail_url, ...(await documentVersionRepository.takeLinks(client, document.id)));
  }
  await client.query("DELETE FROM documents WHERE creator_id = $1 AND creator_type = 'student'", [id]);

  const applications = await client.query(
    `SELECT file->>'link' AS link
       FROM offer_candidacies c
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(c.documents) = 'array' THEN c.documents ELSE '[]'::jsonb END) AS file
      WHERE c.student_id = $1`,
    [id]
  );
  const messages = await client.query(
    `SELECT file->>'link' AS link
       FROM mail_messages m
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(m.extra->'attachments') = 'array' THEN m.extra->'attachments' ELSE '[]'::jsonb END) AS file
      WHERE m.sender_type = 'student' AND m.sender_id = $1`,
    [id]
  );
  links.push(...applications.rows.map((row) => row.link), ...messages.rows.map((row) => row.link));

  // The company keeps the name, class and text of an application, so its own records stay readable.
  await client.query(
    `UPDATE offer_candidacies
        SET documents = '[]'::jsonb,
            extra = (extra - 'portfolioUrl') #- '{studentSnapshot,email}' #- '{studentSnapshot,picture}'
      WHERE student_id = $1`,
    [id]
  );
  await client.query(
    "UPDATE mail_messages SET extra = extra - 'attachments' WHERE sender_type = 'student' AND sender_id = $1",
    [id]
  );
  return links;
};

/**
 * Delete an account with everything that is only about it. Returns null when there is no such
 * account, otherwise the links of its files and its sessions: the caller deletes the files and ends
 * the sessions after the commit. `leftovers` cleans up after an account whose row is already gone.
 */
const remove = async (type, id, { leftovers = false } = {}) =>
  db.withTransaction(async (client) => {
    const [table, picture] = PICTURES[type];
    const found = await client.query(`SELECT ${picture} AS picture FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
    if (!found.rows.length && !leftovers) return null;

    const files = type === "student" ? await removeStudentFiles(client, id) : [];
    const sessions = await removeShared(client, type, id);
    await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
    return { files: [found.rows[0]?.picture, ...files].filter(Boolean), sessions };
  });

/** Students that were deleted before deleting also removed their files. */
const listLeftovers = async () => {
  const result = await db.query(
    `SELECT d.creator_id AS id, COUNT(*)::int AS files
       FROM documents d
      WHERE d.creator_type = 'student' AND d.creator_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM students s WHERE s.id = d.creator_id)
      GROUP BY d.creator_id`
  );
  return result.rows;
};

module.exports = { listLeftovers, remove };
