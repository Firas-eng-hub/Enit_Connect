-- Last day to apply, "YYYY-MM-DD" like the other offer dates. Empty = no deadline.
ALTER TABLE offers ADD COLUMN IF NOT EXISTS apply_by TEXT;
CREATE INDEX IF NOT EXISTS offers_apply_by_idx ON offers (apply_by) WHERE apply_by IS NOT NULL;

-- Which reminders went out, so a daily job that runs twice never repeats one.
CREATE TABLE IF NOT EXISTS sent_reminders (
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  recipient_id UUID NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, subject, recipient_id)
);
CREATE INDEX IF NOT EXISTS sent_reminders_sent_at_idx ON sent_reminders (sent_at);

-- Saved searches that ask for alerts are read for every new offer.
CREATE INDEX IF NOT EXISTS saved_searches_notify_idx ON saved_searches (user_id) WHERE notify;
