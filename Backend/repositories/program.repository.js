const db = require("../db");
const { parseJson } = require("../utils/validation");
const { listUploads } = require("../utils/rich-content");

const mapProgram = (row, pages) => ({
  id: row.id,
  name: row.name,
  summary: row.summary,
  color: row.color,
  cover: row.cover,
  pages,
});

// draft: never published. changed: published, and the draft has moved on since.
const pageStatus = (row) => {
  if (!row.published_at) return "draft";
  return row.has_changes ? "changed" : "published";
};

const mapDraftSummary = (row) => ({
  id: row.id,
  title: row.title,
  status: pageStatus(row),
  updatedAt: row.updated_at,
  publishedAt: row.published_at,
});

const mapDraft = (row) => ({
  ...mapDraftSummary(row),
  programId: row.program_id,
  content: parseJson(row.content, { type: "doc", content: [] }),
});

const HAS_CHANGES = "(title, content) IS DISTINCT FROM (published_title, published_content) AS has_changes";
const DRAFT_COLUMNS = `id, program_id, title, position, published_at, updated_at, ${HAS_CHANGES}`;

const groupPages = (programs, pages, mapPage) =>
  programs.map((program) =>
    mapProgram(program, pages.filter((page) => page.program_id === program.id).map(mapPage))
  );

const listProgramRows = async () => (await db.query("SELECT * FROM programs ORDER BY position, created_at")).rows;

// ---- Students ----

/** Programs that have something to read, with their published topics. */
const listPublished = async () => {
  const [programs, pages] = await Promise.all([
    listProgramRows(),
    db.query(
      `SELECT id, program_id, published_title, published_at FROM program_pages
        WHERE published_at IS NOT NULL ORDER BY position, created_at`
    ),
  ]);
  return groupPages(programs, pages.rows, (row) => ({
    id: row.id,
    title: row.published_title,
    publishedAt: row.published_at,
  })).filter((program) => program.pages.length > 0);
};

const findPublishedPage = async (id) => {
  const result = await db.query(
    `SELECT id, program_id, published_title, published_content, published_at FROM program_pages
      WHERE id = $1 AND published_at IS NOT NULL`,
    [id]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    programId: row.program_id,
    title: row.published_title,
    content: parseJson(row.published_content, { type: "doc", content: [] }),
    publishedAt: row.published_at,
  };
};

// ---- Editor: programs ----

const listDrafts = async () => {
  const [programs, pages] = await Promise.all([
    listProgramRows(),
    db.query(`SELECT ${DRAFT_COLUMNS} FROM program_pages ORDER BY position, created_at`),
  ]);
  return groupPages(programs, pages.rows, mapDraftSummary);
};

const createProgram = async ({ name, summary, color, cover }) => {
  const result = await db.query(
    `INSERT INTO programs (name, summary, color, cover, position)
     VALUES ($1, $2, COALESCE($3, '#14304D'), $4, (SELECT COALESCE(MAX(position), 0) + 1 FROM programs))
     RETURNING *`,
    [name, summary || null, color || null, cover || null]
  );
  return mapProgram(result.rows[0], []);
};

/** Only the given fields change; null clears the summary or the cover. Also returns the old cover. */
const updateProgram = (id, changes) =>
  db.withTransaction(async (client) => {
    const found = await client.query("SELECT * FROM programs WHERE id = $1 FOR UPDATE", [id]);
    const current = found.rows[0];
    if (!current) return null;
    const next = { ...current, ...changes };
    const result = await client.query(
      `UPDATE programs SET name = $2, summary = $3, color = $4, cover = $5, updated_at = now()
        WHERE id = $1 RETURNING *`,
      [id, next.name, next.summary || null, next.color, next.cover || null]
    );
    const { pages, ...program } = mapProgram(result.rows[0]);
    return { program, uploads: listUploads(current.cover) };
  });

/** Deletes a program with its topics. Returns the uploads they used. */
const deleteProgram = (id) =>
  db.withTransaction(async (client) => {
    const pages = await client.query("DELETE FROM program_pages WHERE program_id = $1 RETURNING *", [id]);
    const result = await client.query("DELETE FROM programs WHERE id = $1 RETURNING cover", [id]);
    if (!result.rows[0]) return null;
    const contents = pages.rows.flatMap((page) => [page.content, page.published_content]);
    return { uploads: listUploads(result.rows[0].cover, ...contents) };
  });

const orderPrograms = (ids) =>
  db.query(
    `UPDATE programs p SET position = o.position
       FROM unnest($1::uuid[]) WITH ORDINALITY AS o (id, position) WHERE p.id = o.id`,
    [ids]
  );

// ---- Editor: topics ----

const createPage = async (programId, title) => {
  const result = await db.query(
    `INSERT INTO program_pages (program_id, title, position)
     SELECT p.id, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM program_pages WHERE program_id = p.id)
       FROM programs p WHERE p.id = $1
     RETURNING *`,
    [programId, title]
  );
  return result.rows[0] ? mapDraft(result.rows[0]) : null;
};

const findDraft = async (id) => {
  const result = await db.query(`SELECT *, ${HAS_CHANGES} FROM program_pages WHERE id = $1`, [id]);
  return result.rows[0] ? mapDraft(result.rows[0]) : null;
};

const savePage = async (id, { title, content, publish }) => {
  const published = publish ? ", published_title = $2, published_content = $3, published_at = now()" : "";
  const result = await db.query(
    `UPDATE program_pages SET title = $2, content = $3::jsonb, updated_at = now()${published}
      WHERE id = $1 RETURNING *, ${HAS_CHANGES}`,
    [id, title, JSON.stringify(content)]
  );
  return result.rows[0] ? mapDraft(result.rows[0]) : null;
};

/** Hides a topic from students. The draft stays. */
const unpublishPage = async (id) => {
  const result = await db.query(
    `UPDATE program_pages SET published_title = NULL, published_content = NULL, published_at = NULL
      WHERE id = $1 RETURNING *`,
    [id]
  );
  return result.rows[0] ? mapDraft(result.rows[0]) : null;
};

const deletePage = async (id) => {
  const result = await db.query("DELETE FROM program_pages WHERE id = $1 RETURNING content, published_content", [id]);
  const row = result.rows[0];
  return row ? { uploads: listUploads(row.content, row.published_content) } : null;
};

const orderPages = (programId, ids) =>
  db.query(
    `UPDATE program_pages p SET position = o.position
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o (id, position)
      WHERE p.id = o.id AND p.program_id = $1`,
    [programId, ids]
  );

/** Of these upload names, the ones no program or topic points to any more. */
const findUnusedUploads = async (names) => {
  const result = await db.query(
    `SELECT name FROM unnest($1::text[]) AS name
      WHERE NOT EXISTS (SELECT 1 FROM programs WHERE strpos(cover, name) > 0)
        AND NOT EXISTS (
          SELECT 1 FROM program_pages
           WHERE strpos(content::text, name) > 0 OR strpos(published_content::text, name) > 0
        )`,
    [names]
  );
  return result.rows.map((row) => row.name);
};

module.exports = {
  listPublished,
  findPublishedPage,
  listDrafts,
  createProgram,
  updateProgram,
  deleteProgram,
  orderPrograms,
  createPage,
  findDraft,
  savePage,
  unpublishPage,
  deletePage,
  orderPages,
  findUnusedUploads,
};
