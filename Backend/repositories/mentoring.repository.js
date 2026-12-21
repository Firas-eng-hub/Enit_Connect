const db = require("../db");
const { escapeLike } = require("../utils/sql");
const { parseJson } = require("../utils/validation");

const MAX_PENDING_REQUESTS = 3;

const mapProfile = (row) => ({
  headline: row.headline,
  bio: row.bio,
  topics: parseJson(row.topics, []),
  languages: parseJson(row.languages, []),
  capacity: row.capacity,
  accepting: row.accepting,
});

// People see each other's public profile only: no email, phone or address.
const mapPerson = (row, prefix = "") => ({
  id: row[`${prefix}id`],
  firstname: row[`${prefix}firstname`],
  lastname: row[`${prefix}lastname`],
  picture: row[`${prefix}picture`],
  type: row[`${prefix}type`],
  class: row[`${prefix}class`],
  promotion: row[`${prefix}promotion`],
  workAt: row[`${prefix}work_at`],
  city: row[`${prefix}city`],
  country: row[`${prefix}country`],
  linkedin: row[`${prefix}linkedin`],
});

const personColumns = (alias, prefix) =>
  ["id", "firstname", "lastname", "picture", "type", "class", "promotion", "work_at", "city", "country", "linkedin"]
    .map((column) => `${alias}."${column}" AS ${prefix}${column}`)
    .join(", ");

// ---- Mentor profiles ----

const findProfile = async (studentId) => {
  const result = await db.query("SELECT * FROM mentor_profiles WHERE student_id = $1", [studentId]);
  return result.rows[0] ? mapProfile(result.rows[0]) : null;
};

const saveProfile = async (studentId, data) => {
  const result = await db.query(
    `INSERT INTO mentor_profiles (student_id, headline, bio, topics, languages, capacity, accepting)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (student_id) DO UPDATE
       SET headline = EXCLUDED.headline, bio = EXCLUDED.bio, topics = EXCLUDED.topics,
           languages = EXCLUDED.languages, capacity = EXCLUDED.capacity,
           accepting = EXCLUDED.accepting, updated_at = now()
     RETURNING *`,
    [
      studentId,
      data.headline,
      data.bio || null,
      JSON.stringify(data.topics),
      JSON.stringify(data.languages),
      data.capacity,
      data.accepting,
    ]
  );
  return mapProfile(result.rows[0]);
};

const ACTIVE_COUNT =
  "(SELECT COUNT(*) FROM mentorships a WHERE a.mentor_id = m.student_id AND a.status = 'active')";

/** Mentors taking requests, those with a free place first. */
const listMentors = async (viewerId, { q, topic, company, limit = 24, offset = 0 } = {}) => {
  const params = [viewerId];
  const conditions = ["m.accepting", "s.status = 'Active'", "s.type = 'Alumni'", "s.id <> $1"];
  if (q) {
    params.push(`%${escapeLike(q)}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(coalesce(s.firstname, '') || ' ' || coalesce(s.lastname, '') ILIKE ${p} OR s.work_at ILIKE ${p}
        OR s."class" ILIKE ${p} OR s.promotion ILIKE ${p} OR m.headline ILIKE ${p} OR m.bio ILIKE ${p})`
    );
  }
  if (topic) {
    params.push(JSON.stringify([topic]));
    conditions.push(`m.topics @> $${params.length}::jsonb`);
  }
  if (company) {
    params.push(company.trim().toLowerCase());
    conditions.push(`LOWER(TRIM(s.work_at)) = $${params.length}`);
  }
  params.push(limit, offset);

  const result = await db.query(
    `SELECT m.*, ${personColumns("s", "p_")}, ${ACTIVE_COUNT} AS active_count,
            mine.id AS my_mentorship_id, mine.status AS my_status, COUNT(*) OVER() AS total
       FROM mentor_profiles m
       JOIN students s ON s.id = m.student_id
       LEFT JOIN mentorships mine
         ON mine.mentor_id = m.student_id AND mine.mentee_id = $1 AND mine.status IN ('pending', 'active')
      WHERE ${conditions.join(" AND ")}
      ORDER BY (${ACTIVE_COUNT} >= m.capacity), m.created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return {
    total: Number(result.rows[0]?.total || 0),
    mentors: result.rows.map((row) => {
      const { capacity, accepting, ...profile } = mapProfile(row);
      return {
        ...mapPerson(row, "p_"),
        ...profile,
        placesLeft: Math.max(capacity - Number(row.active_count), 0),
        mine: row.my_mentorship_id ? { id: row.my_mentorship_id, status: row.my_status } : null,
      };
    }),
  };
};

// ---- Mentorships ----

const addMessage = (client, mentorshipId, senderId, body) =>
  client.query("INSERT INTO mentorship_messages (mentorship_id, sender_id, body) VALUES ($1,$2,$3)", [
    mentorshipId,
    senderId,
    body,
  ]);

const lockProfile = async (client, mentorId) => {
  const result = await client.query(
    `SELECT m.*, s.status AS account_status, s.type AS account_type
       FROM mentor_profiles m JOIN students s ON s.id = m.student_id
      WHERE m.student_id = $1 FOR UPDATE OF m`,
    [mentorId]
  );
  return result.rows[0] || null;
};

const countActive = async (client, mentorId) => {
  const result = await client.query(
    "SELECT COUNT(*) AS count FROM mentorships WHERE mentor_id = $1 AND status = 'active'",
    [mentorId]
  );
  return Number(result.rows[0].count);
};

const createRequest = async ({ mentorId, menteeId, topic, message }) =>
  db.withTransaction(async (client) => {
    if (mentorId === menteeId) return { error: "self" };
    // Serialise this student's requests, so the pending limit can't be raced.
    await client.query("SELECT id FROM students WHERE id = $1 FOR UPDATE", [menteeId]);
    const profile = await lockProfile(client, mentorId);
    if (!profile || !profile.accepting || profile.account_status !== "Active" || profile.account_type !== "Alumni") {
      return { error: "unavailable" };
    }
    if ((await countActive(client, mentorId)) >= profile.capacity) return { error: "full" };

    const open = await client.query(
      "SELECT mentor_id, status FROM mentorships WHERE mentee_id = $1 AND status IN ('pending', 'active')",
      [menteeId]
    );
    if (open.rows.some((row) => row.mentor_id === mentorId)) return { error: "duplicate" };
    if (open.rows.filter((row) => row.status === "pending").length >= MAX_PENDING_REQUESTS) {
      return { error: "too_many" };
    }

    const inserted = await client.query(
      `INSERT INTO mentorships (mentor_id, mentee_id, topic, mentee_read_at)
       VALUES ($1,$2,$3,now()) RETURNING id`,
      [mentorId, menteeId, topic]
    );
    await addMessage(client, inserted.rows[0].id, menteeId, message);
    return { id: inserted.rows[0].id };
  });

const lockMentorship = async (client, id, userId) => {
  const result = await client.query("SELECT * FROM mentorships WHERE id = $1 FOR UPDATE", [id]);
  const row = result.rows[0];
  if (!row || (row.mentor_id !== userId && row.mentee_id !== userId)) return null;
  return row;
};

const respond = async ({ id, mentorId, accept, message }) =>
  db.withTransaction(async (client) => {
    const row = await lockMentorship(client, id, mentorId);
    if (!row || row.mentor_id !== mentorId) return { error: "not_found" };
    if (row.status !== "pending") return { error: "closed" };
    if (accept) {
      const profile = await lockProfile(client, mentorId);
      if (!profile || (await countActive(client, mentorId)) >= profile.capacity) return { error: "full" };
    }
    await client.query(
      `UPDATE mentorships
          SET status = $1, responded_at = now(), mentor_read_at = now(),
              closed_at = CASE WHEN $1 = 'declined' THEN now() ELSE NULL END
        WHERE id = $2`,
      [accept ? "active" : "declined", id]
    );
    if (message) await addMessage(client, id, mentorId, message);
    return { mentorship: row };
  });

/** The mentee takes back a request, or either side ends an active mentorship. */
const close = async ({ id, userId }) =>
  db.withTransaction(async (client) => {
    const row = await lockMentorship(client, id, userId);
    if (!row) return { error: "not_found" };
    const cancels = row.status === "pending" && row.mentee_id === userId;
    if (!cancels && row.status !== "active") return { error: "closed" };
    await client.query("UPDATE mentorships SET status = $1, closed_at = now() WHERE id = $2", [
      cancels ? "cancelled" : "ended",
      id,
    ]);
    return { mentorship: row, status: cancels ? "cancelled" : "ended" };
  });

/** `firstUnread` tells whether the other person had read everything before this message. */
const sendMessage = async ({ id, senderId, body }) =>
  db.withTransaction(async (client) => {
    const row = await lockMentorship(client, id, senderId);
    if (!row) return { error: "not_found" };
    if (row.status !== "active") return { error: "closed" };
    const senderIsMentor = row.mentor_id === senderId;
    const otherReadAt = senderIsMentor ? row.mentee_read_at : row.mentor_read_at;
    const unread = await client.query(
      `SELECT COUNT(*) AS count FROM mentorship_messages
        WHERE mentorship_id = $1 AND sender_id = $2 AND created_at > COALESCE($3::timestamptz, 'epoch'::timestamptz)`,
      [id, senderId, otherReadAt]
    );
    await addMessage(client, id, senderId, body);
    await client.query(
      `UPDATE mentorships SET ${senderIsMentor ? "mentor_read_at" : "mentee_read_at"} = now() WHERE id = $1`,
      [id]
    );
    return { mentorship: row, firstUnread: Number(unread.rows[0].count) === 0 };
  });

const MENTORSHIP_SELECT = `
  SELECT ms.*, ${personColumns("mentor", "mentor_p_")}, ${personColumns("mentee", "mentee_p_")},
         last.body AS last_body, last.sender_id AS last_sender_id, last.created_at AS last_at,
         (SELECT COUNT(*) FROM mentorship_messages u
           WHERE u.mentorship_id = ms.id AND u.sender_id <> $1
             AND u.created_at > COALESCE(CASE WHEN ms.mentor_id = $1 THEN ms.mentor_read_at ELSE ms.mentee_read_at END,
                                         'epoch'::timestamptz)) AS unread
    FROM mentorships ms
    JOIN students mentor ON mentor.id = ms.mentor_id
    JOIN students mentee ON mentee.id = ms.mentee_id
    LEFT JOIN LATERAL (
      SELECT body, sender_id, created_at FROM mentorship_messages
       WHERE mentorship_id = ms.id ORDER BY id DESC LIMIT 1
    ) last ON true`;

const mapMentorship = (row, userId) => {
  const role = row.mentor_id === userId ? "mentor" : "mentee";
  return {
    id: row.id,
    role,
    status: row.status,
    topic: row.topic,
    other: mapPerson(row, role === "mentor" ? "mentee_p_" : "mentor_p_"),
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    closedAt: row.closed_at,
    unread: Number(row.unread || 0),
    lastMessage: row.last_at
      ? { body: row.last_body, mine: row.last_sender_id === userId, at: row.last_at }
      : null,
  };
};

const listMentorships = async (userId) => {
  const result = await db.query(
    `${MENTORSHIP_SELECT}
      WHERE ms.mentor_id = $1 OR ms.mentee_id = $1
      ORDER BY COALESCE(last.created_at, ms.created_at) DESC
      LIMIT 100`,
    [userId]
  );
  return result.rows.map((row) => mapMentorship(row, userId));
};

/** One mentorship with its messages. Opening it marks everything as read for this person. */
const openThread = async (id, userId) => {
  const result = await db.query(
    `${MENTORSHIP_SELECT} WHERE ms.id = $2 AND (ms.mentor_id = $1 OR ms.mentee_id = $1)`,
    [userId, id]
  );
  const row = result.rows[0];
  if (!row) return null;
  const messages = await db.query(
    `SELECT * FROM (
       SELECT id, sender_id, body, created_at FROM mentorship_messages
        WHERE mentorship_id = $1 ORDER BY id DESC LIMIT 500
     ) recent ORDER BY id`,
    [id]
  );
  if (Number(row.unread) > 0) {
    await db.query(
      `UPDATE mentorships SET ${row.mentor_id === userId ? "mentor_read_at" : "mentee_read_at"} = now() WHERE id = $1`,
      [id]
    );
  }
  return {
    ...mapMentorship(row, userId),
    unread: 0,
    messages: messages.rows.map((message) => ({
      id: String(message.id),
      mine: message.sender_id === userId,
      body: message.body,
      at: message.created_at,
    })),
  };
};

module.exports = {
  MAX_PENDING_REQUESTS,
  findProfile,
  saveProfile,
  listMentors,
  createRequest,
  respond,
  close,
  sendMessage,
  listMentorships,
  openThread,
};
