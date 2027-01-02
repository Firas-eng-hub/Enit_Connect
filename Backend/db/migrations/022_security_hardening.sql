-- Sessions that were signed out before their access token expired. Rows are only needed until then.
CREATE TABLE IF NOT EXISTS revoked_sessions (
  sid TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS revoked_sessions_expires_at_idx ON revoked_sessions (expires_at);

-- Refresh tokens are stored as hashes. Hashing the existing ones keeps everybody signed in.
UPDATE refresh_tokens SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');

-- Companies that register themselves wait for an admin. The ones already active stay active.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
UPDATE companies SET approved_at = now() WHERE status = 'Active' AND approved_at IS NULL;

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

-- /uploads looks a file up by its name to decide who may read it.
CREATE INDEX IF NOT EXISTS documents_file_name_idx ON documents (regexp_replace(link, '^.*/', ''));
