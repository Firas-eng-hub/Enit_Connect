const nodemailer = require("../config/nodemailer.config");
const { emailVerificationRepository } = require("../repositories");
const { runInBackground } = require("../utils/background");
const { generateVerificationCode, getVerificationExpiry } = require("../utils/verification");
const { appUrl } = require("./notices");

// The same answer whether or not the address already has an account.
const REGISTERED = { message: "Almost done. Check your email to finish." };

/** Send a new code to an account that still waits for its confirmation. At most one per minute. */
const sendNewCode = (type, email) => {
  const code = generateVerificationCode();
  return runInBackground(
    emailVerificationRepository
      .renewCode(type, email, { code, expiresAt: getVerificationExpiry() })
      .then((account) => {
        if (account) nodemailer.sendConfirmationEmail(account.firstname || account.name, account.email, code);
      })
      .catch((err) => console.error("New verification code failed:", err.message || err))
  );
};

/**
 * Somebody registered with an address that already has an account. The form must not say so, but
 * the owner of the address is told.
 */
const tellOwner = (type, account) => {
  if (account.status === "Pending") {
    sendNewCode(type, account.email);
    return;
  }
  nodemailer.sendNotice({
    to: account.email,
    subject: "You already have an ENIT Connect account",
    heading: "You already have an account",
    paragraphs: [
      `Hello ${account.firstname || account.name},`,
      "Somebody just tried to register with this address. It already has an account, so nothing was changed.",
      "If it was you, sign in. You can choose a new password there if you forgot it.",
    ],
    action: { label: "Sign in", url: appUrl("/login") },
    footer: "If it wasn't you, you can ignore this email.",
  });
};

module.exports = { REGISTERED, sendNewCode, tellOwner };
