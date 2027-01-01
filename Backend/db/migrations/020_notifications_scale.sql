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

-- Keep 100 personal notifications instead of 30, and drop the ones already read first.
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
