const { randomUUID } = require("crypto");
const authJwt = require("../middlewares/authJwt");
const { refreshTokenRepository, revokedSessionRepository } = require("../repositories");
const { signAccessToken } = require("../utils/access-token");

// refresh_tokens.user_type is written with a capital.
const STORED_TYPE = { student: "Student", company: "Company", admin: "Admin" };

/** Sign an account in: a new session with its cookies. */
const openSession = async (res, account, userType) => {
  const sid = randomUUID();
  const refreshToken = await refreshTokenRepository.createToken(account.id, STORED_TYPE[userType], sid);
  authJwt.setAuthCookies(res, signAccessToken(account, sid), refreshToken, userType);
};

/** Sign an account out everywhere, at once. */
const endAllSessions = async (userId) => {
  await revokedSessionRepository.revoke(await refreshTokenRepository.deleteByUser(userId));
};

module.exports = { endAllSessions, openSession };
