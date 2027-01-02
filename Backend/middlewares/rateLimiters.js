const rateLimit = require("express-rate-limit");
const { decodeToken, readToken } = require("../utils/access-token");

const ipKey = (req) =>
  typeof rateLimit.ipKeyGenerator === "function" ? rateLimit.ipKeyGenerator(req.ip) : req.ip;

/** The account of a valid token, or null. The route guards still check the account itself. */
const sessionId = (req) => decodeToken(readToken(req))?.id || null;

// General API limit. Signed-in people are counted one by one, because a whole campus can share
// one address; everyone else is counted per address. More room in development.
const isProduction = process.env.NODE_ENV === "production";
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  keyGenerator: (req) => {
    req.sessionId = sessionId(req);
    return req.sessionId ? `account:${req.sessionId}` : ipKey(req);
  },
  limit: (req) => (isProduction ? (req.sessionId ? 400 : 100) : 4000),
  message: { message: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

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

// Guesses of the current password by somebody who found an open session (runs after verifyAccount).
const changePasswordLimiter = limiter({
  windowMinutes: 15,
  max: 10,
  message: "Too many attempts, please try again later.",
  keyGenerator: (req) => String(req.id),
});

const emailKey = (req) => String(req.body?.email || "").toLowerCase();

// Registering, and asking for a new confirmation code. Both send an email to an address anybody
// can type in, so requests that succeed count too. Per address the limit is strict. Per IP it is
// wide, because a whole campus can share one. Runs after validation, which makes the email lowercase.
const signupLimiter = [
  limiter({ windowMinutes: 60, max: 60, message: "Too many registrations, please try again later." }),
  limiter({ windowMinutes: 60, max: 3, message: "Too many registrations, please try again later.", keyGenerator: emailKey }),
];
const resendCodeLimiter = [
  limiter({ windowMinutes: 15, max: 20, message: "Too many requests, please try again later." }),
  limiter({ windowMinutes: 60, max: 5, message: "Too many codes were sent. Please try again in an hour.", keyGenerator: emailKey }),
];

// Second step of the admin sign-in. Every code also allows only 5 guesses, counted in the database.
const adminCodeLimiter = limiter({ windowMinutes: 15, max: 15, message: "Too many attempts, please try again later." });

// Every offer notifies students (runs after the company guard).
const publishOfferLimiter = limiter({
  windowMinutes: 60,
  max: 10,
  message: "You've published many offers. Please try again in an hour.",
  keyGenerator: (req) => String(req.id),
});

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
  apiLimiter,
  verifyLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  changePasswordLimiter,
  signupLimiter,
  resendCodeLimiter,
  adminCodeLimiter,
  publishOfferLimiter,
  mentoringRequestLimiter,
  mentoringMessageLimiter,
};
