const db = require("../db");
const documentRepository = require("./document.repository");
const documentVersionRepository = require("./documentVersion.repository");
const {
  CV_EXTENSIONS,
  STUDENT_MAX_FILES,
  STUDENT_MAX_TOTAL_BYTES,
} = require("../config/documents.config");

// A student's own files. Every change locks the student first, so two uploads at once can't both
// take the last free space, and a file can't be deleted while an application is being sent with it.

const OWN_FILE = "creator_id = $1 AND creator_type = 'student' AND type = 'file'";

const lockStudent = async (client, studentId) => {
  const result = await client.query("SELECT id, firstname, lastname FROM students WHERE id = $1 FOR UPDATE", [
    studentId,
  ]);
  return result.rows[0] || null;
};

const findOwn = async (client, studentId, id) => {
  const result = await client.query(`SELECT * FROM documents WHERE ${OWN_FILE} AND id = $2`, [studentId, id]);
  return result.rows[0] || null;
};

const usageOf = async (client, studentId) => {
  const result = await client.query(
    `SELECT COUNT(*) AS files, COALESCE(SUM(size_bytes), 0) AS bytes FROM documents WHERE ${OWN_FILE}`,
    [studentId]
  );
  return { files: Number(result.rows[0].files), bytes: Number(result.rows[0].bytes) };
};

/** Files that went out with a message or an application stay on disk for the people who got them. */
const wasSent = async (client, studentId, link) => {
  const sent = JSON.stringify([{ link }]);
  const messages = await client.query(
    `SELECT 1 FROM mail_messages
      WHERE sender_id = $1 AND sender_type = 'student' AND extra->'attachments' @> $2::jsonb LIMIT 1`,
    [studentId, sent]
  );
  if (messages.rows.length) return true;
  const applications = await client.query(
    "SELECT 1 FROM offer_candidacies WHERE student_id = $1 AND documents @> $2::jsonb LIMIT 1",
    [studentId, sent]
  );
  return applications.rows.length > 0;
};

/** Links of the files nobody needs once `document` has let go of its current file. */
const releasedLinks = async (client, studentId, document) => {
  const links = [document.link, ...(await documentVersionRepository.takeLinks(client, document.id))];
  const unused = document.thumbnail_url ? [document.thumbnail_url] : [];
  for (const link of links.filter(Boolean)) {
    if (!(await wasSent(client, studentId, link))) unused.push(link);
  }
  return unused;
};

const list = async (studentId) => {
  const result = await db.query(
    `SELECT * FROM documents WHERE ${OWN_FILE} ORDER BY created_at DESC NULLS LAST`,
    [studentId]
  );
  return result.rows;
};

/** Returns `{ document }`, or `{ error }` when the student has no room left. */
const add = async (studentId, file) =>
  db.withTransaction(async (client) => {
    const student = await lockStudent(client, studentId);
    if (!student) return { error: "not_found" };
    const usage = await usageOf(client, studentId);
    if (usage.files >= STUDENT_MAX_FILES) return { error: "too_many_files" };
    if (usage.bytes + file.sizeBytes > STUDENT_MAX_TOTAL_BYTES) return { error: "storage_full" };
    const document = await documentRepository.createDocument(
      {
        ...file,
        creatorId: studentId,
        creatorName: `${student.firstname} ${student.lastname}`,
        creatorType: "student",
      },
      client
    );
    return { document };
  });

const rename = async (studentId, id, title) => {
  const result = await db.query(
    `UPDATE documents SET title = $3, updated_at = now() WHERE ${OWN_FILE} AND id = $2 RETURNING *`,
    [studentId, id, title]
  );
  return result.rows[0] || null;
};

/** Returns `{ document, unused }`: the caller deletes the `unused` files after the commit. */
const replace = async (studentId, id, file) =>
  db.withTransaction(async (client) => {
    await lockStudent(client, studentId);
    const current = await findOwn(client, studentId, id);
    if (!current) return { error: "not_found" };

    // Someone already over the limit may still replace a file with a smaller one.
    const growth = file.sizeBytes - Number(current.size_bytes || 0);
    const usage = await usageOf(client, studentId);
    if (growth > 0 && usage.bytes + growth > STUDENT_MAX_TOTAL_BYTES) return { error: "storage_full" };

    const unused = await releasedLinks(client, studentId, current);
    const result = await client.query(
      `UPDATE documents
          SET link = $2, extension = $3, mime_type = $4, size = $5, size_bytes = $6, scan_status = $7,
              quarantined = $8, scan_error = NULL, scan_checked_at = NULL, thumbnail_url = NULL, updated_at = now()
        WHERE id = $1 RETURNING *`,
      [id, file.link, file.extension, file.mimeType, file.size, file.sizeBytes, file.scanStatus, file.quarantined]
    );
    return { document: result.rows[0], unused };
  });

/** Returns `{ document, unused }` like `replace`. */
const remove = async (studentId, id) =>
  db.withTransaction(async (client) => {
    await lockStudent(client, studentId);
    const current = await findOwn(client, studentId, id);
    if (!current) return { error: "not_found" };
    const unused = await releasedLinks(client, studentId, current);
    await client.query("DELETE FROM documents WHERE id = $1", [id]);
    return { document: current, unused };
  });

/**
 * The CV as an application stores it. It points at the file itself, so the company keeps the exact
 * version that was sent. Call it in the transaction that holds the student's lock.
 */
const describeCv = async (client, studentId, id) => {
  const document = await findOwn(client, studentId, id);
  if (!document) return { error: "cv_missing" };
  if (!CV_EXTENSIONS.includes(document.extension)) return { error: "cv_format" };
  if (document.quarantined) return { error: "cv_blocked" };
  return {
    cv: {
      kind: "cv",
      title: document.title,
      link: document.link,
      extension: document.extension,
      sizeBytes: document.size_bytes === null ? null : Number(document.size_bytes),
    },
  };
};

module.exports = { list, add, rename, replace, remove, describeCv };
