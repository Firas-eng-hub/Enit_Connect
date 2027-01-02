const db = require("../db");

// The documents table holds student files ("My documents", see studentDocument.repository.js) and
// admin files ("Resources", listed here). Rows with type = 'folder' and the columns emplacement,
// tags, category, pinned and version are left over from the former drive and no longer used.

const MAX_LISTED = 500;

// Who can see an admin file (access_level). 'public' is the former name of 'everyone'.
const AUDIENCES = ["private", "students", "companies", "everyone"];

const createDocument = async (data, client = db) => {
  const result = await client.query(
    `INSERT INTO documents (
      creator_id, creator_name, creator_type, date, title, description, type, access_level, link,
      emplacement, extension, mime_type, size, size_bytes, scan_status, quarantined, created_at
    )
    VALUES ($1,$2,$3,now(),$4,$5,'file',$6,$7,'root',$8,$9,$10,$11,$12,$13,now())
    RETURNING *`,
    [
      data.creatorId,
      data.creatorName,
      data.creatorType,
      data.title,
      data.description || null,
      data.accessLevel || "private",
      data.link,
      data.extension || null,
      data.mimeType || null,
      data.size || null,
      data.sizeBytes || null,
      data.scanStatus || "skipped",
      data.quarantined ?? false,
    ]
  );
  return result.rows[0];
};

const listByIds = async (ids) => {
  if (!ids.length) return [];
  const result = await db.query("SELECT * FROM documents WHERE id = ANY($1::uuid[])", [ids]);
  return result.rows;
};

/** Files published by admins, whatever their audience. Old rows have no creator_type. */
const listAdminFiles = async () => {
  const result = await db.query(
    `SELECT * FROM documents
      WHERE type = 'file' AND (creator_type = 'admin' OR creator_type IS NULL)
      ORDER BY created_at DESC NULLS LAST
      LIMIT ${MAX_LISTED}`
  );
  return result.rows;
};

/** Admin files one audience ("students" or "companies") may read. */
const listResources = async (audience) => {
  const result = await db.query(
    `SELECT * FROM documents
      WHERE type = 'file' AND creator_type = 'admin' AND access_level = ANY($1::text[])
      ORDER BY created_at DESC NULLS LAST
      LIMIT ${MAX_LISTED}`,
    [[audience, "everyone", "public"]]
  );
  return result.rows;
};

const ADMIN_FILE = "id = $1 AND type = 'file' AND (creator_type = 'admin' OR creator_type IS NULL)";

// Setting an audience also marks an old row as an admin file, so it shows up in Resources.
const setAudience = async (id, audience) => {
  const result = await db.query(
    `UPDATE documents SET access_level = $2, creator_type = 'admin', updated_at = now()
      WHERE ${ADMIN_FILE} RETURNING *`,
    [id, audience]
  );
  return result.rows[0] || null;
};

const deleteAdminFile = async (id) => {
  const result = await db.query(`DELETE FROM documents WHERE ${ADMIN_FILE} RETURNING *`, [id]);
  return result.rows[0] || null;
};

/** Record a scan result, unless the file was replaced while it was being scanned. */
const updateScanStatus = async (id, { link, scanStatus, scanError, scanCheckedAt, quarantined }) => {
  await db.query(
    `UPDATE documents
        SET scan_status = $3, scan_error = $4, scan_checked_at = $5, quarantined = $6
      WHERE id = $1 AND link = $2`,
    [id, link, scanStatus, scanError, scanCheckedAt, quarantined]
  );
};

/** Student files without an answer from the scanner, oldest first. */
const listUnscanned = async () => {
  const result = await db.query(
    `SELECT id, link, mime_type, size_bytes FROM documents
      WHERE type = 'file' AND scan_status IN ('pending', 'failed') AND link IS NOT NULL
      ORDER BY created_at LIMIT ${MAX_LISTED}`
  );
  return result.rows;
};

const mapDocumentRow = (row) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  extension: row.extension,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes === null || row.size_bytes === undefined ? null : Number(row.size_bytes),
  link: row.link,
  accessLevel: row.access_level === "public" ? "everyone" : row.access_level,
  scanStatus: row.scan_status,
  quarantined: row.quarantined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

module.exports = {
  AUDIENCES,
  createDocument,
  listByIds,
  listAdminFiles,
  listResources,
  setAudience,
  deleteAdminFile,
  listUnscanned,
  updateScanStatus,
  mapDocumentRow,
};
