const db = require("../db");
const { randomUUID } = require("crypto");
const { parseJson } = require("../utils/validation");

// Days are counted in Tunisia, wherever the server runs.
const TODAY = "to_char(now() AT TIME ZONE 'Africa/Tunis', 'YYYY-MM-DD')";

const toJson = (value, fallback) =>
  JSON.stringify(value !== undefined ? value : fallback);

const createOffer = async (data) => {
  const result = await db.query(
    `INSERT INTO offers (
      title, type, start_date, end_date, content, company_id,
      created_at, docs, candidacies_raw, extra, apply_by
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    RETURNING *`,
    [
      data.title,
      data.type,
      data.start,
      data.end || null,
      data.content || null,
      data.companyId,
      data.createdAt || new Date(),
      toJson(data.docs || [], []),
      toJson([], []),
      toJson({}, {}),
      data.applyBy || null,
    ]
  );
  return result.rows[0];
};

const listOffers = async () => {
  const result = await db.query("SELECT * FROM offers ORDER BY created_at DESC NULLS LAST");
  return result.rows;
};

const listOffersByCompany = async (companyId) => {
  const result = await db.query(
    "SELECT * FROM offers WHERE company_id = $1 ORDER BY created_at DESC NULLS LAST",
    [companyId]
  );
  return result.rows;
};

const searchByKey = async (column, key) => {
  const result = await db.query(
    `SELECT * FROM offers WHERE ${column} ILIKE $1 ORDER BY created_at DESC NULLS LAST`,
    [`${key}%`]
  );
  return result.rows;
};

const findById = async (id) => {
  const result = await db.query("SELECT * FROM offers WHERE id = $1", [id]);
  return result.rows[0] || null;
};

const updateOffer = async (id, data) => {
  const result = await db.query(
    `UPDATE offers
     SET title = $1,
         type = $2,
         start_date = $3,
         end_date = $4,
         content = $5,
         docs = $6,
         apply_by = $7
     WHERE id = $8
     RETURNING *`,
    [
      data.title,
      data.type,
      data.start,
      data.end || null,
      data.content || null,
      toJson(data.docs || [], []),
      data.applyBy || null,
      id,
    ]
  );
  return result.rows[0] || null;
};

const deleteOffer = async (id) => {
  const result = await db.query("DELETE FROM offers WHERE id = $1", [id]);
  return result.rowCount > 0;
};

const listCandidacies = async (offerId) => {
  const result = await db.query(
    "SELECT * FROM offer_candidacies WHERE offer_id = $1 ORDER BY created_at DESC NULLS LAST, source_index ASC",
    [offerId]
  );
  return result.rows;
};

/** The applications to these offers that `viewerId` may see: their own, or all of their company's offers. */
const listCandidaciesByOfferIds = async (offerIds, viewerId) => {
  if (!offerIds.length || !viewerId) return [];
  const result = await db.query(
    `SELECT c.*
       FROM offer_candidacies c
       JOIN offers o ON o.id = c.offer_id
      WHERE c.offer_id = ANY($1::uuid[]) AND (c.student_id = $2 OR o.company_id = $2)
      ORDER BY c.created_at DESC NULLS LAST, c.source_index ASC`,
    [offerIds, viewerId]
  );
  return result.rows;
};

// True when `studentId` has applied to at least one offer owned by `companyId`.
const hasCandidacyForCompany = async (companyId, studentId) => {
  const result = await db.query(
    `SELECT 1
       FROM offer_candidacies c
       JOIN offers o ON o.id = c.offer_id
      WHERE o.company_id = $1 AND c.student_id = $2
      LIMIT 1`,
    [companyId, studentId]
  );
  return result.rows.length > 0;
};

const createCandidacy = async (data) => {
  const sourceKey = data.sourceKey || randomUUID();
  const result = await db.query(
    `INSERT INTO offer_candidacies (
      id, offer_id, source_key, source_index, student_id, body, status, created_at, documents, extra
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    RETURNING *`,
    [
      data.id || randomUUID(),
      data.offerId,
      sourceKey,
      data.sourceIndex || 0,
      data.studentId,
      data.body || null,
      data.status || "pending",
      data.createdAt || new Date(),
      toJson(data.documents || [], []),
      toJson(data.extra || {}, {}),
    ]
  );
  return result.rows[0];
};

const mapCandidacyRow = (row) => {
  const extra = parseJson(row.extra, {});
  return {
    _id: row.id,
    studentId: row.student_id,
    body: row.body,
    documents: parseJson(row.documents, []),
    status: row.status,
    createdAt: row.created_at,
    studentSnapshot: extra.studentSnapshot,
  };
};

const mapOfferRow = (row, candidacies = []) => ({
  _id: row.id,
  id: row.id,
  title: row.title,
  type: row.type,
  start: row.start_date,
  end: row.end_date,
  applyBy: row.apply_by || null,
  docs: parseJson(row.docs, []),
  content: row.content,
  companyid: row.company_id,
  companyId: row.company_id,
  createdat: row.created_at,
  createdAt: row.created_at,
  candidacies,
});

const searchAdvanced = async (filters = {}) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (filters.q) {
    conditions.push(`(title ILIKE $${idx} OR content ILIKE $${idx})`);
    params.push(`%${filters.q}%`);
    idx += 1;
  }
  if (filters.type) {
    if (Array.isArray(filters.type)) {
      conditions.push(`type = ANY($${idx}::text[])`);
      params.push(filters.type);
    } else {
      conditions.push(`type = $${idx}`);
      params.push(filters.type);
    }
    idx += 1;
  }
  if (filters.companyId) {
    conditions.push(`company_id = $${idx}`);
    params.push(filters.companyId);
    idx += 1;
  }
  if (filters.dateFrom) {
    conditions.push(`created_at >= $${idx}`);
    params.push(filters.dateFrom);
    idx += 1;
  }
  if (filters.dateTo) {
    conditions.push(`created_at <= $${idx}`);
    params.push(filters.dateTo);
    idx += 1;
  }
  if (filters.active) {
    conditions.push(`(end_date IS NULL OR end_date::date >= CURRENT_DATE)`);
    conditions.push(`(apply_by IS NULL OR apply_by >= ${TODAY})`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sortMap = { title: "title ASC", type: "type ASC", date: "created_at DESC NULLS LAST" };
  const orderBy = sortMap[filters.sort] || "created_at DESC NULLS LAST";

  const limit = Math.min(Math.max(Number(filters.limit) || 20, 1), 100);
  const offset = Math.max(Number(filters.offset) || 0, 0);

  const countResult = await db.query(
    `SELECT COUNT(*) AS total FROM offers ${where}`,
    params
  );
  const totalCount = Number(countResult.rows[0]?.total || 0);

  params.push(limit);
  params.push(offset);
  const result = await db.query(
    `SELECT * FROM offers ${where} ORDER BY ${orderBy} LIMIT $${idx} OFFSET $${idx + 1}`,
    params
  );

  return { rows: result.rows, totalCount };
};

/** Companies to choose from when searching offers. */
const listCompanies = async () => {
  const { rows } = await db.query(
    `SELECT id, name FROM companies c
     WHERE status = 'Active' AND EXISTS (SELECT 1 FROM offers WHERE company_id = c.id)
     ORDER BY lower(name)`
  );
  return rows;
};

module.exports = {
  listCompanies,
  createOffer,
  listOffers,
  listOffersByCompany,
  searchByKey,
  findById,
  updateOffer,
  deleteOffer,
  listCandidacies,
  listCandidaciesByOfferIds,
  createCandidacy,
  hasCandidacyForCompany,
  mapCandidacyRow,
  mapOfferRow,
  searchAdvanced,
};
