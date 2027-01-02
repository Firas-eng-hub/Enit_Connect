const { createHash } = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config/auth.config");

const ACCESS_TOKEN_SECONDS = 24 * 60 * 60;

/** The token of a request: the HTTP-only cookie first, then an Authorization header. */
const readToken = (req) => req.cookies?.accessToken || req.headers?.authorization?.split(" ")[1] || null;

/** `sid` names the session. It stays the same when the tokens are refreshed, so signing out ends all of them. */
const signAccessToken = (account, sid) =>
  jwt.sign({ email: account.email, id: account.id, sid }, config.secret, { expiresIn: ACCESS_TOKEN_SECONDS });

/** What a valid token says, or null. Tokens from before sessions had an id are named after their own hash. */
const decodeToken = (token) => {
  if (!token) return null;
  try {
    const { id, email, sid, iat, exp } = jwt.verify(token, config.secret, { algorithms: ["HS256"] });
    return {
      id,
      email,
      sid: sid || createHash("sha256").update(token).digest("hex"),
      issuedAt: iat,
      expiresAt: exp ? new Date(exp * 1000) : new Date(Date.now() + ACCESS_TOKEN_SECONDS * 1000),
    };
  } catch {
    return null;
  }
};

module.exports = { ACCESS_TOKEN_SECONDS, decodeToken, readToken, signAccessToken };
