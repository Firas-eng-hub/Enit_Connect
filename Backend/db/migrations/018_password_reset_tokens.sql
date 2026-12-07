-- 018: self-service password reset.
--
-- Only a SHA-256 digest of the reset token is stored. The raw token exists only
-- in the emailed link, so a database read (backup, SQL injection, replica) does
-- not yield usable reset links. SHA-256 rather than bcrypt: the token carries
-- 256 bits of entropy, so a slow hash adds nothing and would prevent lookup.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_type TEXT NOT NULL CHECK (user_type IN ('Student', 'Company', 'Admin')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  -- NULL = unused. Set exactly once, when the token is redeemed or superseded.
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx
  ON password_reset_tokens (user_id, user_type);
CREATE INDEX IF NOT EXISTS password_reset_tokens_expires_at_idx
  ON password_reset_tokens (expires_at);

-- Access tokens are stateless JWTs. Recording when a password last changed lets
-- the auth middleware reject every JWT issued before that moment, so a reset
-- ends existing sessions immediately instead of when their 24h expiry lapses.
ALTER TABLE students  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
ALTER TABLE admins    ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
