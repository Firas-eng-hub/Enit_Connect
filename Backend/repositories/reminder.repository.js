const db = require("../db");
const { CLOSED_STATUSES } = require("./application.repository");

const KEEP_DAYS = 120;

/**
 * Mark reminders as sent and return only the ones nobody sent before, so two runs on the same
 * day, or two servers, never remind twice. Each entry is { subject, recipientId, ... }.
 */
const claim = async (kind, entries) => {
  if (!entries.length) return [];
  const result = await db.query(
    `INSERT INTO sent_reminders (kind, subject, recipient_id)
     SELECT $1, * FROM unnest($2::text[], $3::uuid[])
     ON CONFLICT DO NOTHING RETURNING subject, recipient_id`,
    [kind, entries.map((entry) => entry.subject), entries.map((entry) => entry.recipientId)]
  );
  const claimed = new Set(result.rows.map((row) => `${row.subject}|${row.recipient_id}`));
  return entries.filter((entry) => claimed.has(`${entry.subject}|${entry.recipientId}`));
};

const prune = () => db.query(`DELETE FROM sent_reminders WHERE sent_at < now() - interval '${KEEP_DAYS} days'`);

const INTERVIEWS = `
  SELECT i.id, i.mode, i.location, i.chosen_slot, c.id AS candidacy_id, o.id AS offer_id, o.title AS offer_title,
         s.id AS student_id, s.email AS student_email, s.extra AS student_extra,
         concat_ws(' ', s.firstname, s.lastname) AS student_name,
         co.id AS company_id, co.name AS company_name, co.email AS company_email, co.extra AS company_extra
    FROM candidacy_interviews i
    JOIN offer_candidacies c ON c.id = i.candidacy_id AND NOT (COALESCE(c.status, 'pending') = ANY($1::text[]))
    JOIN offers o ON o.id = c.offer_id
    JOIN students s ON s.id = c.student_id
    JOIN companies co ON co.id = o.company_id`;
const OVER = CLOSED_STATUSES.filter((status) => status !== "accepted");

/** Confirmed interviews in the next 30 hours: a morning run covers today and tomorrow morning. */
const listInterviewsSoon = async () =>
  (
    await db.query(
      `${INTERVIEWS} WHERE i.status = 'confirmed' AND i.chosen_slot BETWEEN now() AND now() + interval '30 hours'`,
      [OVER]
    )
  ).rows;

/** Interview times the student hasn't answered for a day, or that are about to pass. */
const listUnansweredInterviews = async () =>
  (
    await db.query(
      `${INTERVIEWS}
        WHERE i.status = 'proposed'
          AND (SELECT max(slot::timestamptz) FROM jsonb_array_elements_text(i.slots) slot) > now()
          AND (i.created_at < now() - interval '20 hours'
               OR (SELECT min(slot::timestamptz) FROM jsonb_array_elements_text(i.slots) slot
                    WHERE slot::timestamptz > now()) < now() + interval '30 hours')`,
      [OVER]
    )
  ).rows;

/** Offers whose last day to apply is between two days ("YYYY-MM-DD"), with who already applied. */
const listClosingOffers = async (from, to) =>
  (
    await db.query(
      `SELECT o.id, o.title, o.content, o.type, o.company_id, o.apply_by, co.name AS company_name,
              ARRAY(SELECT c.student_id FROM offer_candidacies c WHERE c.offer_id = o.id AND c.student_id IS NOT NULL) AS applicants
         FROM offers o
         JOIN companies co ON co.id = o.company_id
        WHERE o.apply_by BETWEEN $1 AND $2`,
      [from, to]
    )
  ).rows;

/** Students with saved-search alerts from the last day that they haven't opened yet. */
const listUnreadAlerts = async (limit) =>
  (
    await db.query(
      `SELECT s.id, s.email, s.extra, s.firstname,
              json_agg(json_build_object('company', n.extra->'params'->>'company', 'offer', n.extra->'params'->>'offer')
                       ORDER BY n.created_at) AS offers
         FROM notifications n
         JOIN students s ON s.id = n.recipient_id AND s.status = 'Active'
        WHERE n.recipient_type = 'student' AND n.read = false AND n.extra->>'key' = 'searchMatch'
          AND n.created_at > now() - interval '24 hours'
          AND COALESCE(s.extra->'preferences'->'notifications'->>'emailNotifications', 'true') <> 'false'
        GROUP BY s.id
        ORDER BY min(n.created_at)
        LIMIT $1`,
      [limit]
    )
  ).rows;

module.exports = {
  claim,
  listClosingOffers,
  listInterviewsSoon,
  listUnansweredInterviews,
  listUnreadAlerts,
  prune,
};
