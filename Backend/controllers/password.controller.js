const bcrypt = require("bcrypt");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config/auth.config");
const nodemailer = require("../config/nodemailer.config");
const authJwt = require("../middlewares/authJwt");
const {
  adminRepository,
  companyRepository,
  passwordResetRepository,
  refreshTokenRepository,
  studentRepository,
} = require("../repositories");
const { runInBackground } = require("../utils/background");
const { serverError } = require("../utils/http");
const {
  generateVerificationCode,
  getVerificationExpiry,
  getVerificationLimits,
} = require("../utils/verification");

const RESEND_COOLDOWN_MS = 60 * 1000;
// With 5 guesses per code this caps an attacker at 50 guesses a day out of 1,000,000 codes.
const MAX_CODES_PER_DAY = 10;

const INVALID_CODE = "That code is wrong or has expired. Check it, or ask for a new one.";

const findAccount = (userType, email) => {
  const repositories = {
    student: studentRepository,
    company: companyRepository,
    admin: adminRepository,
  };
  return repositories[userType].findByEmail(email);
};

const accountName = (userType, account) => {
  if (userType === "student") return account.firstname;
  if (userType === "company") return account.name;
  return "Administrator";
};

// Codes are short, so a plain hash could be reversed from a leaked database. The server
// secret keys the hash and the account id ties it to one account.
const hashCode = (code, userId) =>
  crypto.createHmac("sha256", config.secret).update(`password-reset:${userId}:${code}`).digest("hex");

const sameHash = (left, right) => {
  const a = Buffer.from(String(left), "hex");
  const b = Buffer.from(String(right), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** Create and send a code. Does nothing for unknown accounts or when asked too often. */
const issueCode = async (userType, email) => {
  const account = await findAccount(userType, email);
  if (!account) return false;

  const recent = await passwordResetRepository.recentRequests(userType, account.id);
  if (recent.count >= MAX_CODES_PER_DAY) return false;
  if (recent.lastAt && Date.now() - recent.lastAt.getTime() < RESEND_COOLDOWN_MS) return false;

  const code = generateVerificationCode();
  await passwordResetRepository.createCode({
    userType,
    userId: account.id,
    codeHash: hashCode(code, account.id),
    expiresAt: getVerificationExpiry(),
  });

  const { ttlMinutes } = getVerificationLimits();
  nodemailer.sendNotice({
    to: account.email,
    subject: "Your ENIT Connect reset code",
    heading: "Choose a new password",
    paragraphs: [
      `Hello ${accountName(userType, account)},`,
      `Enter this code on the password reset page. It works once and expires in ${ttlMinutes} minutes.`,
    ],
    code,
    footer:
      "If you didn't ask for this, ignore this email and your password stays the same. Never share this code: nobody from ENIT Connect will ask for it.",
  });
  return true;
};
exports.issueCode = issueCode;

/**
 * Always answers the same way, before the account is even looked up, so neither the text nor
 * the response time tells whether the address has an account.
 */
exports.forgotPassword = (req, res) => {
  const { email, userType } = req.body;
  runInBackground(
    issueCode(userType, email).catch((err) => {
      console.error("Password reset request failed:", err.message || err);
    })
  );
  return res.status(202).send({
    message: "If this address has an account, a code is on its way.",
  });
};

exports.resetPassword = async (req, res) => {
  const { email, userType, code, password } = req.body;
  try {
    // Hash first, whatever happens next: unknown accounts take as long as known ones.
    const passwordHash = await bcrypt.hash(password, 10);
    const account = await findAccount(userType, email);
    const { maxAttempts } = getVerificationLimits();
    const reset = account
      ? await passwordResetRepository.takeAttempt(userType, account.id, maxAttempts)
      : null;

    if (!reset || !sameHash(reset.code_hash, hashCode(code, account.id))) {
      return res.status(400).send({ message: INVALID_CODE, code: "invalid_code" });
    }

    const done = await passwordResetRepository.consume({
      resetId: reset.id,
      userType,
      userId: account.id,
      passwordHash,
    });
    if (!done) {
      return res.status(400).send({ message: INVALID_CODE, code: "invalid_code" });
    }

    nodemailer.sendNotice({
      to: account.email,
      subject: "Your ENIT Connect password was changed",
      heading: "Your password was changed",
      paragraphs: [
        `Hello ${accountName(userType, account)},`,
        "Your password was just changed and every device was signed out. Sign in with the new password to continue.",
      ],
      footer: "If this wasn't you, reset your password again now and check who can read your email.",
    });

    return res.status(200).send({ message: "Password changed. You can sign in now." });
  } catch (err) {
    return serverError(res, err);
  }
};

/**
 * A signed-in account chooses a new password. Every other session ends; this one goes on with
 * new cookies.
 */
exports.changePassword = async (req, res) => {
  try {
    const account = await passwordResetRepository.findAccount(req.id);
    // 400, not 401: the session is fine, and the app would sign out on a 401.
    if (!account || !(await bcrypt.compare(req.body.current_password, account.password || ""))) {
      return res.status(400).send({ message: "The current password is wrong.", code: "wrong_password" });
    }
    if (req.body.password === req.body.current_password) {
      return res.status(400).send({ message: "Choose a password you don't use yet.", code: "same_password" });
    }

    const userType = account.user_type;
    const passwordHash = await bcrypt.hash(req.body.password, 10);
    await passwordResetRepository.changePassword({ userType, userId: account.id, passwordHash });

    const accessToken = jwt.sign({ email: account.email, id: account.id }, config.secret, { expiresIn: "24h" });
    const sessionType = userType[0].toUpperCase() + userType.slice(1);
    const refreshToken = await refreshTokenRepository.createToken(account.id, sessionType);
    authJwt.setAuthCookies(res, accessToken, refreshToken, userType);

    nodemailer.sendNotice({
      to: account.email,
      subject: "Your ENIT Connect password was changed",
      heading: "Your password was changed",
      paragraphs: [
        `Hello ${account.name},`,
        "You changed your password in the settings. Every other device was signed out.",
      ],
      footer: "If this wasn't you, reset your password now from the sign-in page.",
    });
    return res.status(200).send({ message: "Password changed." });
  } catch (err) {
    return serverError(res, err);
  }
};
