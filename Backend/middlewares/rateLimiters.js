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

const limiter = ({ windowMinutes, max, message, keyGenerator }) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(keyGenerator && { keyGenerator }),
    message: { message },
  });

const accountKey = (req) =>
  `${ipKey(req)}|${String(req.body?.userType || "")}|${String(req.body?.email || "").toLowerCase()}`;

// Asking for a reset code. The per-account cooldown and daily cap live in the database
// (password.controller.js), because in-memory counters are not shared between instances.
const forgotPasswordLimiter = [
  limiter({ windowMinutes: 15, max: 20, message: "Too many requests, please try again later." }),
  limiter({ windowMinutes: 15, max: 5, message: "Too many requests, please try again later.", keyGenerator: accountKey }),
];
// Using a reset code.
const resetPasswordLimiter = [
  limiter({ windowMinutes: 15, max: 30, message: "Too many attempts, please try again later." }),
  limiter({ windowMinutes: 15, max: 10, message: "Too many attempts, please try again later.", keyGenerator: accountKey }),
];

// Mentoring writes are counted per signed-in person (runs after verifyToken).
const mentoringRequestLimiter = limiter({
  windowMinutes: 60,
  max: 10,
  message: "You've sent many requests. Please try again in an hour.",
  keyGenerator: (req) => String(req.id),
});
const mentoringMessageLimiter = limiter({
  windowMinutes: 15,
  max: 60,
  message: "You're sending messages too fast. Please wait a few minutes.",
  keyGenerator: (req) => String(req.id),
});

module.exports = {
  verifyLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  mentoringRequestLimiter,
  mentoringMessageLimiter,
};
