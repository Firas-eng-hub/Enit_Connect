const crypto = require("crypto");

const parseNumber = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const RESET_TTL_MINUTES = parseNumber(process.env.PASSWORD_RESET_TTL_MINUTES, 30);

// 32 bytes from the CSPRNG = 256 bits of entropy. Hex rather than base64url so
// the token never contains "--", which the SQL-injection guard rejects.
const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

const generateResetToken = () => crypto.randomBytes(TOKEN_BYTES).toString("hex");

// Only this digest is persisted; see migration 018 for why SHA-256 suffices.
const hashResetToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

const getResetExpiry = () => new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);

const getResetTtlMinutes = () => RESET_TTL_MINUTES;

// The link base comes from configuration only, never from the request's Host
// header: deriving it from the request would let an attacker who triggers a
// reset for a victim point the emailed link at their own domain.
const getResetLinkOrigin = () => {
  const base = process.env.FRONTEND_URL || process.env.APP_URL;
  if (!base) return null;
  try {
    return new URL(base).origin;
  } catch (err) {
    return null;
  }
};

// The token travels in the fragment, which browsers never send to servers and
// never put in Referer headers, so it stays out of access logs.
const buildResetUrl = (origin, token) => `${origin}/reset-password#token=${token}`;

module.exports = {
  TOKEN_PATTERN,
  generateResetToken,
  hashResetToken,
  getResetExpiry,
  getResetTtlMinutes,
  getResetLinkOrigin,
  buildResetUrl,
};
