CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  password TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firstname TEXT NOT NULL,
  lastname TEXT NOT NULL,
  email TEXT NOT NULL,
  password TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Pending',
  confirmation_code TEXT,
  verification_expires_at TIMESTAMPTZ,
  verification_attempts INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  city TEXT,
  address TEXT,
  phone TEXT,
  type TEXT NOT NULL,
  work_at TEXT,
  class TEXT,
  promotion TEXT,
  linkedin TEXT,
  picture TEXT,
  aboutme TEXT,
  latitude TEXT,
  longitude TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS students_email_idx ON students (email);
CREATE INDEX IF NOT EXISTS students_firstname_trgm_idx ON students USING GIN (firstname gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_lastname_trgm_idx ON students USING GIN (lastname gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_email_trgm_idx ON students USING GIN (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_country_trgm_idx ON students USING GIN (country gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_city_trgm_idx ON students USING GIN (city gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_phone_trgm_idx ON students USING GIN (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_class_trgm_idx ON students USING GIN ("class" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_promotion_trgm_idx ON students USING GIN (promotion gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_type_trgm_idx ON students USING GIN (type gin_trgm_ops);
CREATE INDEX IF NOT EXISTS students_search_text_trgm_idx
  ON students
  USING GIN (
    (
      COALESCE(firstname, '') || ' ' ||
      COALESCE(lastname, '') || ' ' ||
      COALESCE(email, '') || ' ' ||
      COALESCE(country, '') || ' ' ||
      COALESCE(city, '') || ' ' ||
      COALESCE(phone, '') || ' ' ||
      COALESCE("class", '') || ' ' ||
      COALESCE(promotion, '') || ' ' ||
      COALESCE(type, '')
    ) gin_trgm_ops
  );

-- City-level map coordinates + scale indexes (see migration 017).
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS lat_city DOUBLE PRECISION GENERATED ALWAYS AS (
    CASE WHEN latitude ~ '^\s*-?[0-9]{1,3}(\.[0-9]+)?\s*$' THEN
      CASE WHEN abs(btrim(latitude)::numeric) <= 90
        THEN round(btrim(latitude)::numeric, 1)::double precision END
    END
  ) STORED;

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS lng_city DOUBLE PRECISION GENERATED ALWAYS AS (
    CASE WHEN longitude ~ '^\s*-?[0-9]{1,3}(\.[0-9]+)?\s*$' THEN
      CASE WHEN abs(btrim(longitude)::numeric) <= 180
        THEN round(btrim(longitude)::numeric, 1)::double precision END
    END
  ) STORED;

-- Map cells: GROUP BY / bbox over active, located students only.
CREATE INDEX IF NOT EXISTS students_map_cell_idx
  ON students (lat_city, lng_city)
  WHERE status = 'Active' AND lat_city IS NOT NULL AND lng_city IS NOT NULL;

-- Map people list: keyset pagination by name.
CREATE INDEX IF NOT EXISTS students_map_name_idx
  ON students (lower(lastname), lower(firstname), id)
  WHERE status = 'Active' AND lat_city IS NOT NULL AND lng_city IS NOT NULL;

-- Fuzzy full-name search (pg_trgm % / similarity / ILIKE).
CREATE INDEX IF NOT EXISTS students_fullname_trgm_idx
  ON students USING GIN ((coalesce(firstname, '') || ' ' || coalesce(lastname, '')) gin_trgm_ops);

-- Paged "newest first" listings.
CREATE INDEX IF NOT EXISTS students_created_at_idx ON students (created_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL DEFAULT 'Active',
  confirmation_code TEXT,
  verification_expires_at TIMESTAMPTZ,
  verification_attempts INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ,
  website TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  phone TEXT NOT NULL,
  about TEXT,
  logo TEXT,
  latitude TEXT,
  longitude TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS companies_email_idx ON companies (email);
CREATE INDEX IF NOT EXISTS companies_name_trgm_idx ON companies USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_email_trgm_idx ON companies USING GIN (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_country_trgm_idx ON companies USING GIN (country gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_city_trgm_idx ON companies USING GIN (city gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_address_trgm_idx ON companies USING GIN (address gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_phone_trgm_idx ON companies USING GIN (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_website_trgm_idx ON companies USING GIN (website gin_trgm_ops);
CREATE INDEX IF NOT EXISTS companies_search_text_trgm_idx
  ON companies
  USING GIN (
    (
      COALESCE(name, '') || ' ' ||
      COALESCE(email, '') || ' ' ||
      COALESCE(website, '') || ' ' ||
      COALESCE(country, '') || ' ' ||
      COALESCE(city, '') || ' ' ||
      COALESCE(phone, '') || ' ' ||
      COALESCE(address, '')
    ) gin_trgm_ops
  );
CREATE INDEX IF NOT EXISTS companies_created_at_idx ON companies (created_at DESC NULLS LAST);


CREATE TABLE IF NOT EXISTS offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  content TEXT,
  company_id UUID,
  created_at TIMESTAMPTZ,
  apply_by TEXT,
  docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  candidacies_raw JSONB NOT NULL DEFAULT '[]'::jsonb,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS offers_company_id_idx ON offers (company_id);
CREATE INDEX IF NOT EXISTS offers_apply_by_idx ON offers (apply_by) WHERE apply_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS offer_candidacies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL,
  source_key TEXT UNIQUE NOT NULL,
  source_index INTEGER,
  student_id UUID,
  body TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS offer_candidacies_offer_id_idx ON offer_candidacies (offer_id);
CREATE INDEX IF NOT EXISTS offer_candidacies_student_id_idx ON offer_candidacies (student_id);

CREATE TABLE IF NOT EXISTS news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date TIMESTAMPTZ,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  picture TEXT,
  docs JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'published',
  audience TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  category TEXT,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS news_status_idx ON news (status);

CREATE TABLE IF NOT EXISTS partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS partners_name_idx ON partners (name);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  date TIMESTAMPTZ,
  read BOOLEAN,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS messages_email_idx ON messages (email);

CREATE TABLE IF NOT EXISTS mail_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  sender_id UUID NOT NULL,
  sender_type TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS mail_messages_sender_idx ON mail_messages (sender_id, sender_type);
CREATE INDEX IF NOT EXISTS mail_messages_sent_at_idx ON mail_messages (sent_at DESC);

CREATE TABLE IF NOT EXISTS mail_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  recipient_type TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_recipients_message_idx ON mail_recipients (message_id);
CREATE INDEX IF NOT EXISTS mail_recipients_recipient_idx ON mail_recipients (recipient_id, recipient_type);

CREATE TABLE IF NOT EXISTS mailbox_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL,
  owner_id UUID NOT NULL,
  owner_type TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'inbox',
  read BOOLEAN NOT NULL DEFAULT FALSE,
  starred BOOLEAN NOT NULL DEFAULT FALSE,
  locked BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS mailbox_items_owner_folder_idx ON mailbox_items (owner_id, owner_type, folder);
CREATE INDEX IF NOT EXISTS mailbox_items_owner_read_idx ON mailbox_items (owner_id, owner_type, read);
CREATE INDEX IF NOT EXISTS mailbox_items_message_idx ON mailbox_items (message_id);

CREATE TABLE IF NOT EXISTS mail_user_policies (
  user_id UUID NOT NULL,
  user_type TEXT NOT NULL,
  sending_locked BOOLEAN NOT NULL DEFAULT FALSE,
  lock_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, user_type)
);

CREATE TABLE IF NOT EXISTS mail_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  actor_type TEXT NOT NULL,
  action TEXT NOT NULL,
  target_message_id UUID,
  target_user_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mail_audit_logs_created_idx ON mail_audit_logs (created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_messages_sender_type_check'
  ) THEN
    ALTER TABLE mail_messages
      ADD CONSTRAINT mail_messages_sender_type_check
      CHECK (sender_type IN ('student', 'company', 'admin', 'system'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_recipients_recipient_type_check'
  ) THEN
    ALTER TABLE mail_recipients
      ADD CONSTRAINT mail_recipients_recipient_type_check
      CHECK (recipient_type IN ('student', 'company', 'admin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_recipients_unique_message_recipient'
  ) THEN
    ALTER TABLE mail_recipients
      ADD CONSTRAINT mail_recipients_unique_message_recipient
      UNIQUE (message_id, recipient_id, recipient_type);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_recipients_message_id_fk'
  ) THEN
    ALTER TABLE mail_recipients
      ADD CONSTRAINT mail_recipients_message_id_fk
      FOREIGN KEY (message_id) REFERENCES mail_messages (id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mailbox_items_owner_type_check'
  ) THEN
    ALTER TABLE mailbox_items
      ADD CONSTRAINT mailbox_items_owner_type_check
      CHECK (owner_type IN ('student', 'company', 'admin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mailbox_items_folder_check'
  ) THEN
    ALTER TABLE mailbox_items
      ADD CONSTRAINT mailbox_items_folder_check
      CHECK (folder IN ('inbox', 'sent', 'drafts', 'trash'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mailbox_items_unique_owner_message_folder'
  ) THEN
    ALTER TABLE mailbox_items
      ADD CONSTRAINT mailbox_items_unique_owner_message_folder
      UNIQUE (message_id, owner_id, owner_type, folder);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mailbox_items_message_id_fk'
  ) THEN
    ALTER TABLE mailbox_items
      ADD CONSTRAINT mailbox_items_message_id_fk
      FOREIGN KEY (message_id) REFERENCES mail_messages (id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_user_policies_user_type_check'
  ) THEN
    ALTER TABLE mail_user_policies
      ADD CONSTRAINT mail_user_policies_user_type_check
      CHECK (user_type IN ('student', 'company', 'admin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'mail_audit_logs_actor_type_check'
  ) THEN
    ALTER TABLE mail_audit_logs
      ADD CONSTRAINT mail_audit_logs_actor_type_check
      CHECK (actor_type IN ('student', 'company', 'admin', 'system'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID,
  creator_name TEXT NOT NULL,
  creator_type TEXT,
  date TIMESTAMPTZ,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
  type TEXT NOT NULL,
  access_level TEXT NOT NULL DEFAULT 'private',
  link TEXT,
  thumbnail_url TEXT,
  emplacement TEXT NOT NULL,
  extension TEXT,
  mime_type TEXT,
  size TEXT,
  size_bytes BIGINT,
  version INTEGER NOT NULL DEFAULT 1,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  last_opened_at TIMESTAMPTZ,
  scan_status TEXT NOT NULL DEFAULT 'clean',
  scan_checked_at TIMESTAMPTZ,
  scan_error TEXT,
  quarantined BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS documents_creator_id_idx ON documents (creator_id);
CREATE INDEX IF NOT EXISTS documents_category_idx ON documents (category);
CREATE INDEX IF NOT EXISTS documents_access_level_idx ON documents (access_level);
CREATE INDEX IF NOT EXISTS documents_scan_status_idx ON documents (scan_status);
-- /uploads looks a file up by its name to decide who may read it.
CREATE INDEX IF NOT EXISTS documents_file_name_idx ON documents (regexp_replace(link, '^.*/', ''));

CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  version INTEGER NOT NULL,
  link TEXT NOT NULL,
  extension TEXT,
  mime_type TEXT,
  size TEXT,
  size_bytes BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS document_versions_document_idx ON document_versions (document_id);

CREATE TABLE IF NOT EXISTS document_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  user_id UUID NOT NULL,
  user_type TEXT NOT NULL,
  access TEXT NOT NULL DEFAULT 'view',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS document_access_unique_idx ON document_access (document_id, user_id, user_type);
CREATE INDEX IF NOT EXISTS document_access_user_idx ON document_access (user_id, user_type);

CREATE TABLE IF NOT EXISTS document_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ,
  password_hash TEXT,
  access TEXT NOT NULL DEFAULT 'view',
  created_by UUID,
  created_by_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS document_shares_document_idx ON document_shares (document_id);

CREATE TABLE IF NOT EXISTS document_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID,
  requester_type TEXT NOT NULL,
  target_id UUID,
  target_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS document_requests_target_idx ON document_requests (target_id, target_type);
CREATE INDEX IF NOT EXISTS document_requests_requester_idx ON document_requests (requester_id, requester_type);

CREATE TABLE IF NOT EXISTS document_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID,
  actor_id UUID,
  actor_type TEXT,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_audit_logs_document_idx ON document_audit_logs (document_id);
CREATE INDEX IF NOT EXISTS document_audit_logs_actor_idx ON document_audit_logs (actor_id, actor_type);
CREATE INDEX IF NOT EXISTS document_audit_logs_action_idx ON document_audit_logs (action);

CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  body TEXT NOT NULL,
  date TIMESTAMPTZ,
  user_name TEXT NOT NULL,
  created_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID,
  recipient_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS notifications_recipient_id_idx ON notifications (recipient_id);
CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx
  ON notifications (recipient_type, recipient_id, created_at DESC NULLS LAST);

CREATE OR REPLACE FUNCTION enforce_notification_limit()
RETURNS trigger AS $$
BEGIN
  DELETE FROM notifications
  WHERE id IN (
    SELECT id FROM notifications
    WHERE recipient_id = NEW.recipient_id
      AND recipient_type = NEW.recipient_type
    ORDER BY read, created_at DESC NULLS LAST
    OFFSET 100
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS notifications_limit_trigger ON notifications;

CREATE TRIGGER notifications_limit_trigger
AFTER INSERT ON notifications
FOR EACH ROW
EXECUTE FUNCTION enforce_notification_limit();

-- Announcements (new offers, news) are stored once for a whole audience instead of once per person.
-- A receipt is written only when somebody reads or removes one.
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audience TEXT NOT NULL,
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS announcements_audience_created_idx ON announcements (audience, created_at DESC);

CREATE TABLE IF NOT EXISTS announcement_receipts (
  announcement_id UUID NOT NULL REFERENCES announcements (id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (recipient_id, announcement_id)
);
CREATE INDEX IF NOT EXISTS announcement_receipts_announcement_idx ON announcement_receipts (announcement_id);

-- Browsers and phones that asked for notifications (Web Push).
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type TEXT NOT NULL,
  recipient_id UUID NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_recipient_idx ON push_subscriptions (recipient_type, recipient_id);

-- "token" is the SHA-256 of the token in the cookie. extra.sid is the session it belongs to.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT UNIQUE NOT NULL,
  user_id UUID,
  user_type TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user_id_idx ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS refresh_tokens_expires_at_idx ON refresh_tokens (expires_at);

-- Sessions that were signed out before their access token expired. Rows are only needed until then.
CREATE TABLE IF NOT EXISTS revoked_sessions (
  sid TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS revoked_sessions_expires_at_idx ON revoked_sessions (expires_at);

-- Second step of the admin sign-in: one emailed code per attempt.
CREATE TABLE IF NOT EXISTS admin_login_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_login_codes_admin_idx ON admin_login_codes (admin_id, created_at DESC);

-- What admins changed, and when. Kept after the admin account is gone, so no foreign key.
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  admin_id UUID NOT NULL,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_logs_admin_idx ON admin_audit_logs (admin_id, created_at DESC);

ALTER TABLE offer_candidacies
  ADD CONSTRAINT offer_candidacies_offer_id_fk
  FOREIGN KEY (offer_id) REFERENCES offers (id) ON DELETE CASCADE;

ALTER TABLE offers
  ADD CONSTRAINT offers_company_id_fk
  FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE SET NULL;

ALTER TABLE offer_candidacies
  ADD CONSTRAINT offer_candidacies_student_id_fk
  FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE SET NULL;

-- ============================================
-- Advanced Search & Company Analytics tables
-- ============================================

-- GIN indexes on offers for fast text search
CREATE INDEX IF NOT EXISTS offers_title_trgm_idx ON offers USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS offers_type_idx ON offers (type);
CREATE INDEX IF NOT EXISTS offers_created_at_idx ON offers (created_at DESC NULLS LAST);

-- Track offer views for analytics
CREATE TABLE IF NOT EXISTS offer_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  viewer_id UUID,
  viewer_type TEXT,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS offer_views_offer_id_idx ON offer_views (offer_id);
CREATE INDEX IF NOT EXISTS offer_views_viewed_at_idx ON offer_views (viewed_at);
CREATE INDEX IF NOT EXISTS offer_views_viewer_idx ON offer_views (viewer_id) WHERE viewer_id IS NOT NULL;

-- Saved searches
CREATE TABLE IF NOT EXISTS saved_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_type TEXT NOT NULL,
  name TEXT NOT NULL,
  filters JSONB NOT NULL DEFAULT '{}'::jsonb,
  notify BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS saved_searches_user_idx ON saved_searches (user_id, user_type);
CREATE INDEX IF NOT EXISTS saved_searches_notify_idx ON saved_searches (user_id) WHERE notify;

-- Which reminders went out, so a daily job that runs twice never repeats one.
CREATE TABLE IF NOT EXISTS sent_reminders (
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  recipient_id UUID NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, subject, recipient_id)
);
CREATE INDEX IF NOT EXISTS sent_reminders_sent_at_idx ON sent_reminders (sent_at);

-- --------------------------------------------
-- Password reset
-- --------------------------------------------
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

-- --------------------------------------------
-- Programs abroad (guides written by one editor)
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  summary TEXT,
  color TEXT NOT NULL DEFAULT '#14304D',
  cover TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- title/content are the editor's draft. Students only ever read the published_* columns.
CREATE TABLE IF NOT EXISTS program_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{"type":"doc","content":[]}'::jsonb,
  position INTEGER NOT NULL DEFAULT 0,
  published_title TEXT,
  published_content JSONB,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS program_pages_program_idx ON program_pages (program_id, position);
