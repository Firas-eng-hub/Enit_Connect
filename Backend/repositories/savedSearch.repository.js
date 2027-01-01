const db = require("../db");

const create = async (data) => {
    const result = await db.query(
        `INSERT INTO saved_searches (user_id, user_type, name, filters, notify)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
        [data.userId, data.userType, data.name, JSON.stringify(data.filters || {}), data.notify || false]
    );
    return mapRow(result.rows[0]);
};

const listByUser = async (userId, userType) => {
    const result = await db.query(
        "SELECT * FROM saved_searches WHERE user_id = $1 AND user_type = $2 ORDER BY updated_at DESC",
        [userId, userType]
    );
    return result.rows.map(mapRow);
};

const findById = async (id) => {
    const result = await db.query(
        "SELECT * FROM saved_searches WHERE id = $1",
        [id]
    );
    return result.rows[0] ? mapRow(result.rows[0]) : null;
};

const update = async (id, userId, data) => {
    const result = await db.query(
        `UPDATE saved_searches
     SET name = COALESCE($1, name),
         filters = COALESCE($2, filters),
         notify = COALESCE($3, notify),
         updated_at = NOW()
     WHERE id = $4 AND user_id = $5
     RETURNING *`,
        [
            data.name || null,
            data.filters ? JSON.stringify(data.filters) : null,
            data.notify !== undefined ? data.notify : null,
            id,
            userId,
        ]
    );
    return result.rows[0] ? mapRow(result.rows[0]) : null;
};

const deleteById = async (id, userId) => {
    const result = await db.query(
        "DELETE FROM saved_searches WHERE id = $1 AND user_id = $2",
        [id, userId]
    );
    return result.rowCount > 0;
};

/**
 * Students whose saved search with alerts on finds this offer, once each, with the name of the
 * search. The filters mean the same as in offerRepository.searchAdvanced. They are compared as
 * text, so one odd stored value can't stop the alerts of everybody else.
 */
const listAlerted = async ({ title, content, type, companyId }) => {
    const result = await db.query(
        `SELECT DISTINCT ON (s.user_id) s.user_id, s.name
           FROM saved_searches s
           JOIN students st ON st.id = s.user_id AND st.status = 'Active'
          WHERE s.notify
            AND strpos(lower($1 || ' ' || $2), lower(COALESCE(s.filters->>'q', ''))) > 0
            AND (COALESCE(s.filters->>'type', '') IN ('', '[]') OR s.filters->'type' @> to_jsonb($3::text))
            AND COALESCE(s.filters->>'companyId', '') IN ('', $4)
            AND COALESCE(s.filters->>'dateFrom', '') <= to_char(now(), 'YYYY-MM-DD')
            AND (COALESCE(s.filters->>'dateTo', '') = '' OR s.filters->>'dateTo' >= to_char(now(), 'YYYY-MM-DD'))
          ORDER BY s.user_id, s.updated_at DESC`,
        [title, content || "", type, String(companyId)]
    );
    return result.rows;
};

const countByUser = async (userId) => {
    const result = await db.query("SELECT COUNT(*) AS count FROM saved_searches WHERE user_id = $1", [userId]);
    return Number(result.rows[0]?.count || 0);
};

const mapRow = (row) => ({
    id: row.id,
    userId: row.user_id,
    userType: row.user_type,
    name: row.name,
    filters: typeof row.filters === "string" ? JSON.parse(row.filters) : row.filters,
    notify: row.notify,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
});

module.exports = {
    create,
    listByUser,
    findById,
    update,
    deleteById,
    countByUser,
    listAlerted,
    mapRow,
};
