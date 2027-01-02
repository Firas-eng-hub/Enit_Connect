const { randomUUID } = require("crypto");
const { serverError } = require("../utils/http");
const { endAllSessions } = require("../helpers/session");
const authJwt = require("../middlewares/authJwt");
const { canEditPrograms } = require("../middlewares/programEditor");
const { decodeToken, readToken, signAccessToken } = require("../utils/access-token");
const {
  refreshTokenRepository,
  revokedSessionRepository,
  studentRepository,
  companyRepository,
  adminRepository,
} = require("../repositories");
const { isUuid } = require("../utils/validation");
const { mergePreferences, readPreferences } = require("../utils/notification-preferences");

const getCurrentUser = async ({ id, preferredType }) => {
  if (!isUuid(id)) return null;
  const requested = String(preferredType || "").trim().toLowerCase();
  const types = ["student", "company", "admin"];
  const ordered = requested
    ? [requested, ...types.filter((type) => type !== requested)]
    : types;

  for (const type of ordered) {
    if (type === "student") {
      const user = await studentRepository.findById(id);
      if (user) return { type, user };
    }
    if (type === "company") {
      const user = await companyRepository.findById(id);
      if (user) return { type, user };
    }
    if (type === "admin") {
      const user = await adminRepository.findById(id);
      if (user) return { type, user };
    }
  }

  return null;
};

const ROLES = { student: studentRepository, company: companyRepository, admin: adminRepository };

// Check authentication status (for frontend guards). Always 200, so the app can start signed out.
exports.checkAuth = async (req, res) => {
  const userType = req.cookies?.userType;
  try {
    const session = req.cookies?.accessToken ? await authJwt.findSession(req) : null;
    const known = session && Object.prototype.hasOwnProperty.call(ROLES, String(userType));
    const user = known ? await ROLES[userType].findById(session.id) : null;
    if (!authJwt.mayUseSession(user, session?.issuedAt)) {
      return res.status(200).json({ authenticated: false });
    }

    return res.status(200).json({
      authenticated: true,
      userType,
      user: {
        id: user.id,
        email: user.email,
        name: user.firstname ? `${user.firstname} ${user.lastname}` : user.name || 'Administrator',
        // "Student" or "Alumni", so the interface can name the account correctly.
        // canEditPrograms only shows the editor's menu entry; the API checks every request itself.
        ...(userType === 'student' && { accountType: user.type, canEditPrograms: canEditPrograms(user) }),
      }
    });
  } catch (err) {
    console.error("Auth check failed:", err);
    return res.status(500).json({ authenticated: false, message: "Internal server error" });
  }
};

exports.getPreferences = async (req, res) => {
  try {
    const current = await getCurrentUser({
      id: req.id,
      preferredType: req.cookies?.userType,
    });
    if (!current) {
      return res.status(401).send({ message: "Unauthorized!" });
    }

    return res.status(200).send({
      notifications: readPreferences(current.type, current.user),
    });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.updatePreferences = async (req, res) => {
  try {
    const current = await getCurrentUser({
      id: req.id,
      preferredType: req.cookies?.userType,
    });
    if (!current) {
      return res.status(401).send({ message: "Unauthorized!" });
    }

    const patch = {};
    if (typeof req.body.emailNotifications === "boolean") {
      patch.emailNotifications = req.body.emailNotifications;
    }
    if (typeof req.body.pushNotifications === "boolean") {
      patch.pushNotifications = req.body.pushNotifications;
    }

    if (Array.isArray(req.body.muted)) {
      patch.muted = req.body.muted;
    }

    const mergedExtra = mergePreferences(current.user.extra, patch);

    let updated = null;
    if (current.type === "student") {
      updated = await studentRepository.updateExtra(current.user.id, mergedExtra);
    } else if (current.type === "company") {
      updated = await companyRepository.updateExtra(current.user.id, mergedExtra);
    } else if (current.type === "admin") {
      updated = await adminRepository.updateExtra(current.user.id, mergedExtra);
    }

    if (!updated) {
      return res.status(404).send({ message: "User not found." });
    }

    return res.status(200).send({
      message: "Preferences updated.",
      notifications: readPreferences(current.type, updated),
    });
  } catch (err) {
    return serverError(res, err);
  }
};

// Grace window for concurrent refresh requests that race the rotation
const REFRESH_REUSE_GRACE_MS = 30 * 1000;

// Refresh access token using refresh token from cookie
exports.refreshToken = async (req, res) => {
  // Get refresh token from cookie or body (backward compatibility)
  const requestToken = req.cookies?.refreshToken || req.body?.refreshToken;

  if (!requestToken) {
    authJwt.clearAuthCookies(res);
    return res.sendStatus(401);
  }

  try {
    // Find refresh token in database
    const refreshToken = await refreshTokenRepository.findByToken(requestToken);

    if (!refreshToken) {
      // Clear invalid cookies
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    // Check if token is expired
    if (new Date(refreshToken.expires_at) < new Date()) {
      await refreshTokenRepository.deleteById(refreshToken.id);
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    // Reuse detection: a rotated token presented again after the grace window
    // means it was likely stolen -> revoke every session of that user.
    const rotatedAt = refreshToken.extra?.rotated_at ? new Date(refreshToken.extra.rotated_at) : null;
    if (rotatedAt && Date.now() - rotatedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
      await endAllSessions(refreshToken.user_id);
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    const userType = String(refreshToken.user_type).toLowerCase();
    const user = Object.prototype.hasOwnProperty.call(ROLES, userType)
      ? await ROLES[userType].findById(refreshToken.user_id)
      : null;
    if (!authJwt.mayUseSession(user)) {
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    // The session keeps its id, so signing out also ends the tokens issued here.
    const sid = refreshToken.extra?.sid || randomUUID();
    const newAccessToken = signAccessToken(user, sid);

    // Rotate the refresh token. If another request already rotated it within the
    // grace window (concurrent refreshes), only re-issue the access token.
    const claimed = await refreshTokenRepository.markRotated(requestToken);
    if (claimed) {
      const newRefreshToken = await refreshTokenRepository.createToken(user.id, refreshToken.user_type, sid);
      authJwt.setAuthCookies(res, newAccessToken, newRefreshToken, userType);
    } else {
      authJwt.setAccessCookie(res, newAccessToken, userType);
    }

    return res.status(200).json({
      message: "Token refreshed successfully",
      userType: userType
    });

  } catch (err) {
    console.error("Refresh token failed:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/** Sign out: the cookies go, and the tokens of this session stop working everywhere. */
exports.logout = async (req, res) => {
  const requestToken = req.cookies?.refreshToken || req.body?.refreshToken;
  authJwt.clearAuthCookies(res);

  try {
    const access = decodeToken(readToken(req));
    const refresh = requestToken ? await refreshTokenRepository.findByToken(requestToken) : null;
    await revokedSessionRepository.revoke([access?.sid, refresh?.extra?.sid]);
    if (refresh) {
      await refreshTokenRepository.deleteById(refresh.id);
      if (refresh.extra?.sid) await refreshTokenRepository.deleteBySession(refresh.user_id, refresh.extra.sid);
    }
    return res.status(200).json({ message: "Logged out successfully!" });
  } catch (err) {
    console.error("Logout failed:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};
