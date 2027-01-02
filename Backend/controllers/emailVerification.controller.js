const { askForReview } = require("../helpers/company-review");
const { sendNewCode } = require("../helpers/registration");
const { emailVerificationRepository } = require("../repositories");
const { serverError } = require("../utils/http");
const { getVerificationLimits } = require("../utils/verification");

// One answer for every reason, so it doesn't tell which addresses have an account.
const INVALID_CODE = { message: "That code is wrong or has expired. Check it, or ask for a new one.", code: "invalid_code" };

exports.confirm = (type) => async (req, res) => {
  try {
    const { email, code } = req.body;
    const account = await emailVerificationRepository.takeAttempt(type, email, getVerificationLimits().maxAttempts);
    const confirmed =
      account && account.confirmation_code === code ? await emailVerificationRepository.confirm(type, account.id) : null;
    if (!confirmed) return res.status(400).send(INVALID_CODE);

    const waiting = confirmed.status === "Review";
    if (waiting) await askForReview(confirmed);
    return res.status(200).send({ message: "Account Verified!", waitingForApproval: waiting });
  } catch (err) {
    return serverError(res, err);
  }
};

/** Answers before the account is looked up, so the response time tells nothing either. */
exports.resend = (type) => (req, res) => {
  sendNewCode(type, req.body.email);
  return res.status(200).send({ message: "If that email exists, a new verification code has been sent." });
};
