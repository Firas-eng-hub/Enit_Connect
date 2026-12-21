-- Password reset, application tracking (stages, history, interviews) and alumni mentoring.

-- --------------------------------------------
-- Password reset
-- --------------------------------------------
-- When the password last changed. Access tokens issued before it are refused by the role guards.
ALTER TABLE students ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

-- One row per code sent. Only the newest unused row of an account is valid.
CREATE TABLE IF NOT EXISTS password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_type TEXT NOT NULL,
  user_id UUID NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets (user_type, user_id, created_at DESC);

-- --------------------------------------------
-- Application tracking
-- --------------------------------------------
-- offer_candidacies.status: pending, reviewing, shortlisted, interview, accepted, rejected, withdrawn
ALTER TABLE offer_candidacies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

-- Append-only history. "status" is the stage the application is in after the event.
CREATE TABLE IF NOT EXISTS candidacy_events (
  id BIGSERIAL PRIMARY KEY,
  candidacy_id UUID NOT NULL REFERENCES offer_candidacies (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  message TEXT,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS candidacy_events_candidacy_idx ON candidacy_events (candidacy_id, id);

-- slots: JSON array of ISO timestamps offered by the company.
CREATE TABLE IF NOT EXISTS candidacy_interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidacy_id UUID NOT NULL REFERENCES offer_candidacies (id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'proposed',
  mode TEXT NOT NULL,
  location TEXT,
  note TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 45,
  slots JSONB NOT NULL DEFAULT '[]'::jsonb,
  chosen_slot TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS candidacy_interviews_candidacy_idx ON candidacy_interviews (candidacy_id, created_at);
-- At most one live interview per application.
CREATE UNIQUE INDEX IF NOT EXISTS candidacy_interviews_open_idx ON candidacy_interviews (candidacy_id)
  WHERE status IN ('proposed', 'confirmed');

-- Give every existing application its first event, so the timeline is never empty.
INSERT INTO candidacy_events (candidacy_id, type, status, actor_type, created_at)
SELECT c.id, 'applied', 'pending', 'student', COALESCE(c.created_at, now())
  FROM offer_candidacies c
 WHERE NOT EXISTS (SELECT 1 FROM candidacy_events e WHERE e.candidacy_id = c.id);

-- --------------------------------------------
-- Alumni mentoring
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS mentor_profiles (
  student_id UUID PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  headline TEXT NOT NULL,
  bio TEXT,
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  languages JSONB NOT NULL DEFAULT '[]'::jsonb,
  capacity INTEGER NOT NULL DEFAULT 3,
  accepting BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- status: pending, active, declined, cancelled, ended
CREATE TABLE IF NOT EXISTS mentorships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  mentee_id UUID NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  mentor_read_at TIMESTAMPTZ,
  mentee_read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS mentorships_mentor_idx ON mentorships (mentor_id, status);
CREATE INDEX IF NOT EXISTS mentorships_mentee_idx ON mentorships (mentee_id, status);
-- One live conversation per pair.
CREATE UNIQUE INDEX IF NOT EXISTS mentorships_open_pair_idx ON mentorships (mentor_id, mentee_id)
  WHERE status IN ('pending', 'active');

CREATE TABLE IF NOT EXISTS mentorship_messages (
  id BIGSERIAL PRIMARY KEY,
  mentorship_id UUID NOT NULL REFERENCES mentorships (id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mentorship_messages_thread_idx ON mentorship_messages (mentorship_id, id);
