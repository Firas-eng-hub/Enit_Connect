const db = require("../db");
const { escapeLike } = require("../utils/sql");

// List/search columns: never password, confirmation codes or `extra`.
const LIST_COLUMNS = `id, name, email, status, country, city, address, phone, website, logo, about,
  latitude, longitude, created_at`;
const toJson = (value, fallback) =>
  JSON.stringify(value !== undefined ? value : fallback);

const createCompany = async (data) => {
  const result = await db.query(
    `INSERT INTO companies (
      status, confirmation_code, verification_expires_at, verification_attempts, name, email, password, website,
      address, city, country, phone, about, logo, latitude, longitude, created_at, updated_at, extra, approved_at
    )
    VALUES (
      $1,$2,$3,$4,$5,$6,$7,
      $8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20
    )
    RETURNING *`,
    [
      data.status || "Pending",
      data.confirmationCode || null,
      data.verificationExpiresAt || null,
      data.verificationAttempts || 0,
      data.name,
      data.email,
      data.password,
      data.website,
      data.address,
      data.city,
      data.country,
      data.phone,
      data.about || null,
      data.logo || null,
      data.latitude || null,
      data.longitude || null,
      data.createdAt || new Date(),
      data.updatedAt || null,
      toJson(data.extra || {}, {}),
      data.approvedAt || null,
    ]
  );
  return result.rows[0];
};

const findByEmail = async (email) => {
  const result = await db.query("SELECT * FROM companies WHERE LOWER(email) = LOWER($1)", [email]);
  return result.rows[0] || null;
};

const findById = async (id) => {
  const result = await db.query("SELECT * FROM companies WHERE id = $1", [id]);
  return result.rows[0] || null;
};

const findByName = async (name) => {
  const result = await db.query("SELECT * FROM companies WHERE LOWER(name) = LOWER($1)", [name]);
  return result.rows[0] || null;
};

const listPage = async ({ limit = 200, offset = 0, activeOnly = false } = {}) => {
  const result = await db.query(
    `SELECT ${LIST_COLUMNS} FROM companies ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC NULLS LAST LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows;
};

/** Fuzzy company-name search via pg_trgm (companies_name_trgm_idx). */
const searchByName = async (query, { limit = 20, activeOnly = true } = {}) => {
  const q = String(query).trim();
  const result = await db.query(
    `SELECT ${LIST_COLUMNS}
     FROM companies
     WHERE (name % $1 OR name ILIKE $2) ${activeOnly ? "AND status = 'Active'" : ""}
     ORDER BY similarity(name, $1) DESC, id
     LIMIT $3`,
    [q, `%${escapeLike(q)}%`, limit]
  );
  return result.rows;
};

const listForStudentBrowse = async ({ query = "", limit = 50, offset = 0 } = {}) => {
  const normalizedQuery = String(query || "").trim();
  const pattern = `%${normalizedQuery}%`;

  const [countResult, rowsResult] = await Promise.all([
    db.query(
      `SELECT COUNT(*)::int AS total
       FROM companies
       WHERE status = 'Active'
         AND ($1::text = '' OR name ILIKE $2 OR email ILIKE $2)`,
      [normalizedQuery, pattern]
    ),
    db.query(
      `SELECT id, name, email, logo
       FROM companies
       WHERE status = 'Active'
         AND ($1::text = '' OR name ILIKE $2 OR email ILIKE $2)
       ORDER BY created_at DESC NULLS LAST
       LIMIT $3
       OFFSET $4`,
      [normalizedQuery, pattern, limit, offset]
    ),
  ]);

  return {
    rows: rowsResult.rows,
    total: Number(countResult.rows[0]?.total || 0),
  };
};

const listIds = async () => {
  const result = await db.query("SELECT id FROM companies");
  return result.rows.map((row) => row.id);
};

// `column` must come from a caller-side allowlist (pickAllowed).
const searchByKey = async (column, key, { limit = 50, offset = 0, activeOnly = false } = {}) => {
  const result = await db.query(
    `SELECT ${LIST_COLUMNS} FROM companies
     WHERE ${column} ILIKE $1 ${activeOnly ? "AND status = 'Active'" : ""}
     ORDER BY created_at DESC NULLS LAST
     LIMIT $2 OFFSET $3`,
    [`${escapeLike(key)}%`, limit, offset]
  );
  return result.rows;
};

const updateCompany = async (id, data) => {
  const result = await db.query(
    `UPDATE companies
     SET name = COALESCE($1, name),
         country = COALESCE($2, country),
         city = COALESCE($3, city),
         address = COALESCE($4, address),
         phone = COALESCE($5, phone),
         website = COALESCE($6, website),
         about = COALESCE($7, about),
         updated_at = now()
     WHERE id = $8
     RETURNING *`,
    [
      data.name || null,
      data.country || null,
      data.city || null,
      data.address || null,
      data.phone || null,
      data.website || null,
      data.about || null,
      id,
    ]
  );
  return result.rows[0] || null;
};

/** Store the new logo and return the link of the one it replaces. */
const updateLogo = async (id, logo) => {
  const result = await db.query(
    `UPDATE companies SET logo = $1, updated_at = now()
       FROM (SELECT id, logo FROM companies WHERE id = $2 FOR UPDATE) previous
      WHERE companies.id = previous.id
      RETURNING previous.logo AS previous`,
    [logo, id]
  );
  return result.rows[0]?.previous || null;
};

const setCoordinates = (id, { latitude, longitude }) =>
  db.query("UPDATE companies SET latitude = $2, longitude = $3 WHERE id = $1", [id, latitude, longitude]);

/**
 * An admin approves the company. Returns it, or null when it doesn't exist or was approved before.
 * One that hasn't confirmed its email yet becomes active as soon as it does.
 */
const approve = async (id) => {
  const result = await db.query(
    `UPDATE companies
        SET approved_at = now(), status = CASE WHEN status = 'Review' THEN 'Active' ELSE status END, updated_at = now()
      WHERE id = $1 AND approved_at IS NULL
      RETURNING *`,
    [id]
  );
  return result.rows[0] || null;
};

const updateExtra = async (id, extra) => {
  const result = await db.query(
    `UPDATE companies
     SET extra = $1::jsonb,
         updated_at = now()
     WHERE id = $2
     RETURNING *`,
    [toJson(extra || {}, {}), id]
  );
  return result.rows[0] || null;
};

const findByIds = async (ids) => {
  if (!ids.length) return [];
  const result = await db.query(
    "SELECT * FROM companies WHERE id = ANY($1::uuid[])",
    [ids]
  );
  return result.rows;
};

module.exports = {
  createCompany,
  findByEmail,
  findById,
  findByName,
  listPage,
  listForStudentBrowse,
  listIds,
  searchByKey,
  searchByName,
  updateCompany,
  updateLogo,
  setCoordinates,
  approve,
  updateExtra,
  findByIds,
};
