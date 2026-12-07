const rateLimit = require("express-rate-limit");

const ipKey = (req) =>
  typeof rateLimit.ipKeyGenerator === "function" ? rateLimit.ipKeyGenerator(req.ip) : req.ip;

// Brute-force guard for 6-digit email verification codes (keyed by IP + email,
// plus a coarser per-IP cap so rotating the email doesn't help).
const verifyPerEmail = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKey(req)}|${String(req.body?.email || "").toLowerCase()}`,
  message: { message: "Too many verification attempts, please try again later." },
});

const verifyPerIp = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts, please try again later." },
});

const verifyLimiter = [verifyPerIp, verifyPerEmail];

// Password reset requests send an email, so cap them per target address
// regardless of IP: rotating IPs must not let anyone flood a victim's inbox.
// The 429 is the same whether or not the account exists, so it reveals nothing.
const forgotPasswordPerEmail = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `forgot|${String(req.body?.email || "").trim().toLowerCase()}`,
  message: { message: "Too many password reset requests, please try again later." },
});

// Looser than per-email: a campus network puts many students behind one IP.
const forgotPasswordPerIp = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests, please try again later." },
});

const forgotPasswordLimiter = [forgotPasswordPerIp, forgotPasswordPerEmail];

// Tokens carry 256 bits of entropy, so this is hygiene rather than the defence.
// Only failed attempts count: a successful reset is not abuse.
const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: "Too many password reset attempts, please try again later." },
});

// Signed-in password change: a stolen session must not be able to brute-force
// the current password. Keyed by account (runs after verifyToken), failures only.
const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `change-password|${req.id}`,
  message: { message: "Too many password change attempts, please try again later." },
});

module.exports = { verifyLimiter, forgotPasswordLimiter, resetPasswordLimiter, changePasswordLimiter };
