const db = require("../db");
const { parseJson } = require("../utils/validation");

// Read side of application tracking: full applications with their history and interviews,
// loaded in a fixed number of queries whatever the number of applications.

const MAX_APPLICATIONS = 300;

const groupBy = (rows, key) => {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  }
  return groups;
};

const loadHistory = async (ids) => {
  if (!ids.length) return { events: new Map(), interviews: new Map() };
  const [events, interviews] = await Promise.all([
    db.query(
      `SELECT candidacy_id, type, status, actor_type, message, extra, created_at
         FROM candidacy_events WHERE candidacy_id = ANY($1::uuid[]) ORDER BY id`,
      [ids]
    ),
    db.query(
      `SELECT * FROM candidacy_interviews WHERE candidacy_id = ANY($1::uuid[]) ORDER BY created_at`,
      [ids]
    ),
  ]);
  return {
    events: groupBy(events.rows, "candidacy_id"),
    interviews: groupBy(interviews.rows, "candidacy_id"),
  };
};

const mapEvent = (row) => ({
  type: row.type,
  status: row.status,
  actor: row.actor_type,
  message: row.message,
  slot: parseJson(row.extra, {}).slot || null,
  at: row.created_at,
});

const mapInterview = (row) => ({
  id: row.id,
  status: row.status,
  mode: row.mode,
  location: row.location,
  note: row.note,
  durationMinutes: row.duration_minutes,
  slots: parseJson(row.slots, []),
  chosenSlot: row.chosen_slot,
  createdAt: row.created_at,
});

/** The CV and portfolio sent with an application. Hidden once the student deleted their account. */
const mapAttachments = (row) => {
  if (!row.student_id) return { cv: null, portfolioUrl: null };
  const cv = parseJson(row.documents, []).find((entry) => entry?.kind === "cv");
  return {
    cv: cv ? { title: cv.title, link: cv.link, extension: cv.extension, sizeBytes: cv.sizeBytes } : null,
    portfolioUrl: parseJson(row.extra, {}).portfolioUrl || null,
  };
};

const mapBase = (row, history) => ({
  id: row.id,
  status: row.status,
  body: row.body,
  ...mapAttachments(row),
  appliedAt: row.created_at,
  updatedAt: row.updated_at || row.created_at,
  events: (history.events.get(row.id) || []).map(mapEvent),
  interviews: (history.interviews.get(row.id) || []).map(mapInterview),
});

/** Active mentors per employer, for "ask an alum who works there". Names are compared in lower case. */
const countMentorsByCompany = async (companyNames, excludeStudentId) => {
  const names = [...new Set(companyNames.filter(Boolean).map((name) => name.trim().toLowerCase()))];
  if (!names.length) return new Map();
  const result = await db.query(
    `SELECT LOWER(TRIM(s.work_at)) AS company, COUNT(*) AS count
       FROM mentor_profiles m
       JOIN students s ON s.id = m.student_id
      WHERE m.accepting AND s.status = 'Active' AND s.type = 'Alumni' AND s.id <> $2
        AND LOWER(TRIM(s.work_at)) = ANY($1::text[])
      GROUP BY LOWER(TRIM(s.work_at))`,
    [names, excludeStudentId]
  );
  return new Map(result.rows.map((row) => [row.company, Number(row.count)]));
};

const STUDENT_SELECT = `
  SELECT c.id, COALESCE(c.status, 'pending') AS status, c.body, c.created_at, c.updated_at,
         c.student_id, c.documents, c.extra,
         o.id AS offer_id, o.title, o.type, o.start_date, o.end_date,
         co.id AS company_id, co.name AS company_name, co.logo AS company_logo, co.city AS company_city,
         co.website AS company_website
    FROM offer_candidacies c
    JOIN offers o ON o.id = c.offer_id
    LEFT JOIN companies co ON co.id = o.company_id`;

const listForStudent = async (studentId, candidacyId = null) => {
  const params = [studentId];
  if (candidacyId) params.push(candidacyId);
  const result = await db.query(
    `${STUDENT_SELECT}
      WHERE c.student_id = $1 ${candidacyId ? "AND c.id = $2" : ""}
      ORDER BY c.created_at DESC NULLS LAST
      LIMIT ${MAX_APPLICATIONS}`,
    params
  );
  const rows = result.rows;
  const [history, mentors] = await Promise.all([
    loadHistory(rows.map((row) => row.id)),
    countMentorsByCompany(rows.map((row) => row.company_name), studentId),
  ]);
  return rows.map((row) => ({
    ...mapBase(row, history),
    offer: { id: row.offer_id, title: row.title, type: row.type, start: row.start_date, end: row.end_date },
    company: row.company_id
      ? {
          id: row.company_id,
          name: row.company_name,
          logo: row.company_logo,
          city: row.company_city,
          website: row.company_website,
        }
      : null,
    mentorsAtCompany: mentors.get(String(row.company_name || "").trim().toLowerCase()) || 0,
  }));
};

const findForStudent = async (candidacyId, studentId) =>
  (await listForStudent(studentId, candidacyId))[0] || null;

const mapApplicant = (row) => {
  const snapshot = parseJson(row.extra, {}).studentSnapshot || {};
  const deleted = !row.student_id;
  return {
    id: row.student_id,
    deleted,
    firstname: row.firstname || snapshot.firstname || null,
    lastname: row.lastname || snapshot.lastname || null,
    type: row.type || snapshot.type || null,
    class: row.class || snapshot.class || null,
    promotion: row.promotion || snapshot.promotion || null,
    picture: row.picture || null,
    email: row.email || null,
    phone: row.phone || null,
    city: row.city || null,
    country: row.country || null,
    linkedin: row.linkedin || null,
    aboutme: row.aboutme || null,
  };
};

/** Applications of one offer. The caller checks that the company owns the offer. */
const listForOffer = async (offerId, candidacyId = null) => {
  const params = [offerId];
  if (candidacyId) params.push(candidacyId);
  const result = await db.query(
    `SELECT c.id, COALESCE(c.status, 'pending') AS status, c.body, c.created_at, c.updated_at, c.documents, c.extra,
            s.id AS student_id, s.firstname, s.lastname, s.type, s."class", s.promotion, s.picture,
            s.email, s.phone, s.city, s.country, s.linkedin, s.aboutme
       FROM offer_candidacies c
       LEFT JOIN students s ON s.id = c.student_id
      WHERE c.offer_id = $1 ${candidacyId ? "AND c.id = $2" : ""}
      ORDER BY c.created_at DESC NULLS LAST`,
    params
  );
  const history = await loadHistory(result.rows.map((row) => row.id));
  return result.rows.map((row) => ({ ...mapBase(row, history), applicant: mapApplicant(row) }));
};

const findForCompany = async (candidacyId, companyId) => {
  const owner = await db.query(
    `SELECT c.offer_id FROM offer_candidacies c JOIN offers o ON o.id = c.offer_id
      WHERE c.id = $1 AND o.company_id = $2`,
    [candidacyId, companyId]
  );
  if (!owner.rows.length) return null;
  return (await listForOffer(owner.rows[0].offer_id, candidacyId))[0] || null;
};

module.exports = { listForStudent, findForStudent, listForOffer, findForCompany };
