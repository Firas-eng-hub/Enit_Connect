const db = require("../db");
const { randomUUID } = require("crypto");
const { parseJson } = require("../utils/validation");
const { describeCv } = require("./studentDocument.repository");

// Stages of an application. "pending" is the stored name of "sent, not opened yet".
const CLOSED_STATUSES = ["accepted", "rejected", "withdrawn"];
const OPEN_INTERVIEW_STATUSES = ["proposed", "confirmed"];

const toJson = (value) => JSON.stringify(value);

const addEvent = (client, { candidacyId, type, status, actorType, message, extra }) =>
  client.query(
    `INSERT INTO candidacy_events (candidacy_id, type, status, actor_type, message, extra)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [candidacyId, type, status, actorType, message || null, toJson(extra || {})]
  );

const setStatus = (client, candidacyId, status) =>
  client.query("UPDATE offer_candidacies SET status = $1, updated_at = now() WHERE id = $2", [
    status,
    candidacyId,
  ]);

const cancelInterviews = (client, candidacyId, statuses = OPEN_INTERVIEW_STATUSES) =>
  client.query(
    `UPDATE candidacy_interviews SET status = 'cancelled'
      WHERE candidacy_id = $1 AND status = ANY($2::text[])`,
    [candidacyId, statuses]
  );

/**
 * Lock one application for the rest of the transaction. Returns null unless `ownerId` is the
 * student who applied (as "student") or the company that owns the offer (as "company").
 */
const lockApplication = async (client, candidacyId, ownerType, ownerId) => {
  const result = await client.query(
    `SELECT c.id, c.offer_id, c.student_id, COALESCE(c.status, 'pending') AS status,
            o.company_id, o.title AS offer_title
       FROM offer_candidacies c
       JOIN offers o ON o.id = c.offer_id
      WHERE c.id = $1
      FOR UPDATE OF c`,
    [candidacyId]
  );
  const row = result.rows[0];
  if (!row) return null;
  const actualOwner = ownerType === "student" ? row.student_id : row.company_id;
  return actualOwner && String(actualOwner) === String(ownerId) ? row : null;
};

const findInterview = async (client, interviewId) => {
  const result = await client.query("SELECT * FROM candidacy_interviews WHERE id = $1", [interviewId]);
  return result.rows[0] || null;
};

/**
 * Store an application. Returns `{ duplicate: true, id }` when a live one already exists, or
 * `{ error }` when the chosen CV can't be sent.
 */
const apply = async ({ offerId, studentId, body, cvId, extra }) =>
  db.withTransaction(async (client) => {
    // Locking the student makes a double click wait for the first request instead of racing it.
    await client.query("SELECT id FROM students WHERE id = $1 FOR UPDATE", [studentId]);
    const existing = await client.query(
      `SELECT id FROM offer_candidacies
        WHERE offer_id = $1 AND student_id = $2 AND COALESCE(status, 'pending') <> 'withdrawn'
        LIMIT 1`,
      [offerId, studentId]
    );
    if (existing.rows.length) return { duplicate: true, id: existing.rows[0].id };

    const chosen = cvId ? await describeCv(client, studentId, cvId) : null;
    if (chosen?.error) return { error: chosen.error };

    const id = randomUUID();
    await client.query(
      `INSERT INTO offer_candidacies (
         id, offer_id, source_key, source_index, student_id, body, status, created_at, documents, extra
       )
       VALUES ($1,$2,$3,(SELECT COUNT(*) FROM offer_candidacies WHERE offer_id = $2),$4,$5,'pending',now(),$6,$7)`,
      [id, offerId, randomUUID(), studentId, body, toJson(chosen ? [chosen.cv] : []), toJson(extra || {})]
    );
    await addEvent(client, { candidacyId: id, type: "applied", status: "pending", actorType: "student" });
    return { duplicate: false, id };
  });

/** The company opened the application for the first time. */
const markViewed = async ({ candidacyId, companyId }) =>
  db.withTransaction(async (client) => {
    const row = await lockApplication(client, candidacyId, "company", companyId);
    if (!row) return { error: "not_found" };
    if (row.status !== "pending") return { application: row, changed: false };
    await setStatus(client, row.id, "reviewing");
    await addEvent(client, { candidacyId: row.id, type: "viewed", status: "reviewing", actorType: "company" });
    return { application: row, changed: true };
  });

/** The company moves the application to another stage. */
const changeStatus = async ({ candidacyId, companyId, status, message }) =>
  db.withTransaction(async (client) => {
    const row = await lockApplication(client, candidacyId, "company", companyId);
    if (!row) return { error: "not_found" };
    if (row.status === "withdrawn") return { error: "withdrawn" };
    if (row.status === status) return { error: "unchanged" };

    await setStatus(client, row.id, status);
    if (status === "rejected") await cancelInterviews(client, row.id);
    if (status === "accepted") await cancelInterviews(client, row.id, ["proposed"]);
    await addEvent(client, { candidacyId: row.id, type: "status", status, actorType: "company", message });
    return { application: row };
  });

/** The student leaves the process. Allowed until the company has said no. */
const withdraw = async ({ candidacyId, studentId, message }) =>
  db.withTransaction(async (client) => {
    const row = await lockApplication(client, candidacyId, "student", studentId);
    if (!row) return { error: "not_found" };
    if (row.status === "withdrawn" || row.status === "rejected") return { error: "closed" };

    await setStatus(client, row.id, "withdrawn");
    await cancelInterviews(client, row.id);
    await addEvent(client, {
      candidacyId: row.id,
      type: "withdrawn",
      status: "withdrawn",
      actorType: "student",
      message,
    });
    return { application: row };
  });

/** The company offers interview times. Replaces an earlier live proposal. */
const proposeInterview = async ({ candidacyId, companyId, mode, location, note, durationMinutes, slots }) =>
  db.withTransaction(async (client) => {
    const row = await lockApplication(client, candidacyId, "company", companyId);
    if (!row) return { error: "not_found" };
    if (CLOSED_STATUSES.includes(row.status)) return { error: "closed" };

    await cancelInterviews(client, row.id);
    const inserted = await client.query(
      `INSERT INTO candidacy_interviews (candidacy_id, mode, location, note, duration_minutes, slots)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [row.id, mode, location || null, note || null, durationMinutes, toJson(slots)]
    );
    if (row.status !== "interview") await setStatus(client, row.id, "interview");
    await addEvent(client, {
      candidacyId: row.id,
      type: "interview_proposed",
      status: "interview",
      actorType: "company",
      message: note,
      extra: { interviewId: inserted.rows[0].id, slots: slots.length },
    });
    return { application: row, interview: inserted.rows[0] };
  });

const cancelInterview = async ({ interviewId, companyId, message }) =>
  db.withTransaction(async (client) => {
    const found = await findInterview(client, interviewId);
    if (!found) return { error: "not_found" };
    const row = await lockApplication(client, found.candidacy_id, "company", companyId);
    if (!row) return { error: "not_found" };
    // Read again: the first read happened before the lock.
    const interview = await findInterview(client, interviewId);
    if (!OPEN_INTERVIEW_STATUSES.includes(interview.status)) return { error: "closed" };

    await client.query("UPDATE candidacy_interviews SET status = 'cancelled' WHERE id = $1", [interviewId]);
    await addEvent(client, {
      candidacyId: row.id,
      type: "interview_cancelled",
      status: row.status,
      actorType: "company",
      message,
      extra: { interviewId, slot: interview.chosen_slot },
    });
    return { application: row, interview };
  });

/** The student picks one of the offered times. */
const confirmInterview = async ({ interviewId, studentId, slot }) =>
  db.withTransaction(async (client) => {
    const found = await findInterview(client, interviewId);
    if (!found) return { error: "not_found" };
    const row = await lockApplication(client, found.candidacy_id, "student", studentId);
    if (!row) return { error: "not_found" };
    const interview = await findInterview(client, interviewId);
    if (interview.status !== "proposed") return { error: "closed" };

    const wanted = new Date(slot).getTime();
    const offered = parseJson(interview.slots, []).map((value) => new Date(value).getTime());
    if (!offered.includes(wanted)) return { error: "unknown_slot" };
    if (wanted <= Date.now()) return { error: "past_slot" };

    const updated = await client.query(
      `UPDATE candidacy_interviews
          SET status = 'confirmed', chosen_slot = $1, responded_at = now()
        WHERE id = $2 RETURNING *`,
      [new Date(wanted), interviewId]
    );
    await addEvent(client, {
      candidacyId: row.id,
      type: "interview_confirmed",
      status: row.status,
      actorType: "student",
      extra: { interviewId, slot: new Date(wanted).toISOString() },
    });
    return { application: row, interview: updated.rows[0] };
  });

/** None of the times work, or a confirmed time no longer does: ask for others. */
const declineInterview = async ({ interviewId, studentId, message }) =>
  db.withTransaction(async (client) => {
    const found = await findInterview(client, interviewId);
    if (!found) return { error: "not_found" };
    const row = await lockApplication(client, found.candidacy_id, "student", studentId);
    if (!row) return { error: "not_found" };
    const interview = await findInterview(client, interviewId);
    if (!OPEN_INTERVIEW_STATUSES.includes(interview.status)) return { error: "closed" };

    await client.query(
      "UPDATE candidacy_interviews SET status = 'declined', responded_at = now() WHERE id = $1",
      [interviewId]
    );
    await addEvent(client, {
      candidacyId: row.id,
      type: "interview_declined",
      status: row.status,
      actorType: "student",
      message,
      extra: { interviewId, slot: interview.chosen_slot },
    });
    return { application: row, interview };
  });

/** One interview with everything a calendar entry needs, for either party. */
const findInterviewForParty = async (interviewId, userId) => {
  const result = await db.query(
    `SELECT i.*, o.title AS offer_title, co.name AS company_name,
            s.firstname AS student_firstname, s.lastname AS student_lastname
       FROM candidacy_interviews i
       JOIN offer_candidacies c ON c.id = i.candidacy_id
       JOIN offers o ON o.id = c.offer_id
       LEFT JOIN companies co ON co.id = o.company_id
       LEFT JOIN students s ON s.id = c.student_id
      WHERE i.id = $1 AND (c.student_id = $2 OR o.company_id = $2)`,
    [interviewId, userId]
  );
  return result.rows[0] || null;
};

/** Both parties of an application, with what the notification emails need. */
const findParties = async (candidacyId) => {
  const result = await db.query(
    `SELECT c.id, o.id AS offer_id, o.title AS offer_title,
            s.id AS student_id, s.firstname AS student_firstname, s.lastname AS student_lastname,
            s.email AS student_email, s.extra AS student_extra,
            co.id AS company_id, co.name AS company_name, co.email AS company_email, co.extra AS company_extra
       FROM offer_candidacies c
       JOIN offers o ON o.id = c.offer_id
       LEFT JOIN students s ON s.id = c.student_id
       LEFT JOIN companies co ON co.id = o.company_id
      WHERE c.id = $1`,
    [candidacyId]
  );
  return result.rows[0] || null;
};

module.exports = {
  CLOSED_STATUSES,
  OPEN_INTERVIEW_STATUSES,
  apply,
  markViewed,
  changeStatus,
  withdraw,
  proposeInterview,
  cancelInterview,
  confirmInterview,
  declineInterview,
  findInterviewForParty,
  findParties,
};
