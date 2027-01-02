const { isUuid } = require("../utils/validation");
const { decodeToken, readToken } = require("../utils/access-token");
const {
  adminRepository,
  studentRepository,
  companyRepository,
  passwordResetRepository,
  revokedSessionRepository,
} = require("../repositories");
const { auditAdminRequest } = require("./adminAudit");

// Cookie configuration for JWT tokens (env-driven for production)
const cookieOptions = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: process.env.COOKIE_SAMESITE || 'lax',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
  ...(process.env.COOKIE_DOMAIN && { domain: process.env.COOKIE_DOMAIN }),
};

const refreshCookieOptions = {
  ...cookieOptions,
  maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days for refresh token
};

// Helper function to set auth cookies
exports.setAuthCookies = (res, accessToken, refreshToken, userType) => {
  res.cookie('accessToken', accessToken, cookieOptions);
  res.cookie('refreshToken', refreshToken, refreshCookieOptions);
  res.cookie('userType', userType, cookieOptions); // HttpOnly: the client gets the role from /api/auth/check
};

// Refresh only the short-lived access token (refresh cookie left untouched)
exports.setAccessCookie = (res, accessToken, userType) => {
  res.cookie('accessToken', accessToken, cookieOptions);
  res.cookie('userType', userType, cookieOptions);
};

// Helper function to clear auth cookies.
// The clearing options MUST mirror the attributes used when the cookies were
// set (secure / sameSite / domain), otherwise the browser treats them as a
// different cookie and logout silently leaves the session in place.
exports.clearAuthCookies = (res) => {
  const { maxAge, ...clearOptions } = cookieOptions;
  res.clearCookie('accessToken', clearOptions);
  res.clearCookie('refreshToken', clearOptions);
  res.clearCookie('userType', clearOptions);
};

const serverFailure = (res) => (err) => {
  console.error("Session check failed:", err.message || err);
  res.status(500).send({ message: "Internal server error." });
};

/** The session of a request: a valid token that wasn't signed out. Null otherwise. */
const findSession = async (req) => {
  const session = decodeToken(readToken(req));
  if (!session || !isUuid(session.id)) return null;
  return (await revokedSessionRepository.isRevoked(session.sid)) ? null : session;
};
exports.findSession = findSession;

// Verify token from cookie or Authorization header (for backward compatibility)
exports.verifyToken = (req, res, next) => {
  if (!readToken(req)) {
    return res.status(403).send({ message: "No token provided!" });
  }
  return findSession(req)
    .then((session) => {
      if (!session) {
        res.status(401).send({ message: "Unauthorized! Token invalid or expired." });
        return;
      }
      req.id = session.id;
      req.email = session.email;
      req.tokenIssuedAt = session.issuedAt;
      next();
    })
    .catch(serverFailure(res));
};

// A password change must end the sessions opened with the old password. Refresh tokens are
// deleted at that moment; access tokens are stateless, so they are compared by issue time.
const isIssuedBeforePasswordChange = (user, issuedAt) => {
  if (!user?.password_changed_at || !issuedAt) return false;
  return issuedAt < Math.floor(new Date(user.password_changed_at).getTime() / 1000);
};

/** Whether this account may still use a session opened at `issuedAt`. Admins have no status. */
const mayUseSession = (account, issuedAt) =>
  Boolean(account) &&
  (account.status === undefined || account.status === "Active") &&
  !isIssuedBeforePasswordChange(account, issuedAt);
exports.mayUseSession = mayUseSession;

// The same check for routes open to every role, which no role guard protects.
const currentSession = (req, res, next) => {
  passwordResetRepository.findPasswordState(req.id)
    .then((account) => {
      if (!mayUseSession(account, req.tokenIssuedAt)) {
        res.status(401).send({ message: "Unauthorized!" });
      } else {
        next();
      }
    })
    .catch(serverFailure(res));
};
/** For any signed-in account. Use verifyToken only in front of a role guard. */
exports.verifyAccount = [exports.verifyToken, currentSession];

/** Who is asking, on routes that also answer visitors: `{ id, type }`, or null for a visitor. */
exports.findViewer = async (req) => {
  const session = await findSession(req);
  if (!session) return null;
  const account = await passwordResetRepository.findPasswordState(session.id);
  return mayUseSession(account, session.issuedAt) ? { id: session.id, type: account.user_type } : null;
};

// Identity comes ONLY from the verified token, never from the query string.
const roleGuard = (role, repository) => (req, res, next) => {
  if (!isUuid(req.id)) {
    return res.status(401).send({ message: "Unauthorized!" });
  }
  return repository.findById(req.id)
    .then((account) => {
      if (!mayUseSession(account, req.tokenIssuedAt)) {
        res.status(401).send({ message: "Unauthorized!" });
        return;
      }
      req.userRole = role;
      req.account = account;
      if (role === "admin") auditAdminRequest(req, res);
      next();
    })
    .catch(serverFailure(res));
};

exports.isAdmin = roleGuard("admin", adminRepository);
exports.isStudent = roleGuard("student", studentRepository);
exports.isCompany = roleGuard("company", companyRepository);

/** For routes with the account's own id in the path. Put it before an upload, so nothing is stored for others. */
exports.isSelf = (req, res, next) =>
  req.id === req.params.id ? next() : res.status(403).send({ message: "Forbidden." });
