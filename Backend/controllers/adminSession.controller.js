const nodemailer = require("../config/nodemailer.config");
const { openSession } = require("../helpers/session");
const { recordAdminAction } = require("../middlewares/adminAudit");
const { adminLoginCodeRepository, adminRepository } = require("../repositories");
const { serverError } = require("../utils/http");
const { passwordMatches } = require("../utils/password");
const {
  codeMatches,
  generateVerificationCode,
  getVerificationExpiry,
  getVerificationLimits,
  hashCode,
} = require("../utils/verification");

const PURPOSE = "admin-login";
const INVALID_CODE = { message: "That code is wrong or has expired. Sign in again to get a new one.", code: "invalid_code" };

/**
 * Admins also enter a code sent to their email. Without an email account the code can't be sent,
 * and ADMIN_LOGIN_CODE=off is the way back in when the admin address can't receive mail.
 */
const needsCode = () => {
  if (String(process.env.ADMIN_LOGIN_CODE || "").trim().toLowerCase() === "off") return false;
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) return true;
  console.warn("[SECURITY] EMAIL_USER/EMAIL_PASS are not set: admins sign in with the password only.");
  return false;
};

const signIn = async (req, res, admin) => {
  await openSession(res, admin, "admin");
  recordAdminAction(req, admin.id, "sign in");
  return res.status(200).send({ name: "Administrator", id: admin.id, email: admin.email, userType: "admin" });
};

exports.signin = async (req, res) => {
  try {
    const admin = await adminRepository.findByEmail(req.body.email);
    if (!(await passwordMatches(req.body.password, admin))) {
      return res.status(401).send({ message: "Invalid email or password." });
    }
    if (!needsCode()) return await signIn(req, res, admin);

    const code = generateVerificationCode();
    const challenge = await adminLoginCodeRepository.create({
      adminId: admin.id,
      codeHash: hashCode(PURPOSE, admin.id, code),
      expiresAt: getVerificationExpiry(),
    });
    if (!challenge) {
      return res.status(429).send({ message: "Too many sign-in codes were sent today.", code: "too_many_codes" });
    }
    nodemailer.sendNotice({
      to: admin.email,
      subject: "Your ENIT Connect sign-in code",
      heading: "Finish signing in",
      paragraphs: [
        "Somebody entered your admin password.",
        `To sign in, enter this code. It works once and expires in ${getVerificationLimits().ttlMinutes} minutes.`,
      ],
      code,
      footer: "If this wasn't you, change your password now: somebody else knows it. Never share this code.",
    });
    return res.status(202).send({ codeRequired: true, challenge });
  } catch (err) {
    return serverError(res, err, "Login failed. Please try again later.");
  }
};

/** Second step: `challenge` comes from signin, so only somebody who knew the password can guess. */
exports.verifyCode = async (req, res) => {
  const { challenge, code } = req.body;
  try {
    const attempt = await adminLoginCodeRepository.takeAttempt(challenge, getVerificationLimits().maxAttempts);
    if (!attempt || !codeMatches(attempt.code_hash, PURPOSE, attempt.admin_id, code)) {
      return res.status(400).send(INVALID_CODE);
    }
    const admin = await adminRepository.findById(attempt.admin_id);
    // A password changed in the meantime makes the first step worthless.
    const changed = admin?.password_changed_at && new Date(admin.password_changed_at) > new Date(attempt.created_at);
    if (!admin || changed || !(await adminLoginCodeRepository.consume(attempt.id))) {
      return res.status(400).send(INVALID_CODE);
    }
    return await signIn(req, res, admin);
  } catch (err) {
    return serverError(res, err, "Login failed. Please try again later.");
  }
};
