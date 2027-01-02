const crypto = require("crypto");
const config = require("../config/auth.config");

const parseNumber = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const MAX_ATTEMPTS = parseNumber(process.env.VERIFICATION_MAX_ATTEMPTS, 5);
const CODE_TTL_MINUTES = parseNumber(process.env.VERIFICATION_CODE_TTL_MINUTES, 15);

// Cryptographically secure 6-digit code (pentest M-09: was Math.random()).
const generateVerificationCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");

const getVerificationExpiry = () =>
  new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000);

const getVerificationLimits = () => ({
  maxAttempts: MAX_ATTEMPTS,
  ttlMinutes: CODE_TTL_MINUTES,
});

// Codes are short, so a plain hash could be reversed from a leaked database. The server secret
// keys the hash, and the purpose and the account id tie it to one use of one account.
const hashCode = (purpose, accountId, code) =>
  crypto.createHmac("sha256", config.secret).update(`${purpose}:${accountId}:${code}`).digest("hex");

const codeMatches = (storedHash, purpose, accountId, code) => {
  const a = Buffer.from(String(storedHash), "hex");
  const b = Buffer.from(hashCode(purpose, accountId, code), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

module.exports = {
  codeMatches,
  hashCode,
  generateVerificationCode,
  getVerificationExpiry,
  getVerificationLimits,
};
