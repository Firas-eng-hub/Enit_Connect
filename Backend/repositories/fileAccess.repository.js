const db = require("../db");

// Who may read a file in /uploads. A file is known by its name, because stored links carry
// whatever address the site had at the time. `names` holds the name as it was sent and decoded.

const AUDIENCE = { student: "students", company: "companies" };
const nameIn = (column) => `regexp_replace(${column}, '^.*/', '') = ANY($1::text[])`;
/** The file appears in a JSON list of files. */
const listedIn = (column) =>
  `EXISTS (SELECT 1 FROM unnest($1::text[]) AS name WHERE position('/' || name || '"' IN ${column}::text) > 0)`;

const found = async (sql, params) => (await db.query(sql, params)).rows[0]?.found === true;

/** The scanner found a virus in it. */
const isInfected = (names) =>
  found(`SELECT EXISTS (SELECT 1 FROM documents WHERE ${nameIn("link")} AND scan_status = 'infected') AS found`, [names]);

/** Somebody's document, or an old version or preview of one. */
const isDocument = (names) =>
  found(`SELECT EXISTS (SELECT 1 FROM documents WHERE ${nameIn("link")} OR ${nameIn("thumbnail_url")}) AS found`, [names]);

/** Attached to published news, which visitors can read. */
const isInNews = (names) =>
  found(`SELECT EXISTS (SELECT 1 FROM news WHERE status = 'published' AND ${listedIn("docs")}) AS found`, [names]);

/**
 * True for the student's own file, a resource published for the reader's role, a file on an
 * application the reader sent or received, and an attachment in the reader's mailbox.
 */
const canRead = ({ id, type }, names) =>
  found(
    `SELECT (
       EXISTS (SELECT 1 FROM documents
                WHERE ${nameIn("link")}
                  AND ((creator_type = 'student' AND creator_id = $2 AND $3 = 'student')
                       OR (creator_type = 'admin' AND access_level = ANY($4::text[]))))
       OR EXISTS (SELECT 1 FROM offer_candidacies c JOIN offers o ON o.id = c.offer_id
                   WHERE (c.student_id = $2 OR o.company_id = $2) AND ${listedIn("c.documents")})
       OR EXISTS (SELECT 1 FROM mailbox_items i JOIN mail_messages m ON m.id = i.message_id
                   WHERE i.owner_id = $2 AND i.owner_type = $3 AND ${listedIn("m.extra")})
       OR EXISTS (SELECT 1 FROM offers WHERE ${listedIn("docs")})
     ) AS found`,
    [names, id, type, [AUDIENCE[type], "everyone", "public"].filter(Boolean)]
  );

module.exports = { canRead, isDocument, isInNews, isInfected };
