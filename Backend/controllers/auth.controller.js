const { serverError } = require("../utils/http");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const config = require("../config/auth.config");
const authJwt = require("../middlewares/authJwt");
const nodemailer = require("../config/nodemailer.config");
const {
  refreshTokenRepository,
  studentRepository,
  companyRepository,
  adminRepository,
  passwordResetRepository,
} = require("../repositories");
const { isUuid } = require("../utils/validation");
const {
  generateResetToken,
  hashResetToken,
  getResetExpiry,
  getResetTtlMinutes,
  getResetLinkOrigin,
  buildResetUrl,
} = require("../utils/passwordReset");

const DEFAULT_NOTIFICATION_PREFERENCES = {
  emailNotifications: true,
  pushNotifications: true,
};

const parseExtra = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
};

const getNotificationPreferences = (extraValue) => {
  const extra = parseExtra(extraValue);
  const stored = extra?.preferences?.notifications || {};
  return {
    emailNotifications:
      typeof stored.emailNotifications === "boolean"
        ? stored.emailNotifications
        : DEFAULT_NOTIFICATION_PREFERENCES.emailNotifications,
    pushNotifications:
      typeof stored.pushNotifications === "boolean"
        ? stored.pushNotifications
        : DEFAULT_NOTIFICATION_PREFERENCES.pushNotifications,
  };
};

const applyNotificationPreferences = (extraValue, nextPreferences) => {
  const extra = parseExtra(extraValue);
  const current = getNotificationPreferences(extra);
  return {
    ...extra,
    preferences: {
      ...(extra.preferences || {}),
      notifications: {
        ...current,
        ...nextPreferences,
      },
    },
  };
};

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

// Check authentication status (for frontend guards)
exports.checkAuth = async (req, res) => {
  try {
    const token = req.cookies?.accessToken;

    if (!token) {
      // Return 200 with authenticated: false (not 401) so frontend can handle gracefully
      return res.status(200).json({ authenticated: false });
    }

    jwt.verify(token, config.secret, { algorithms: ["HS256"] }, async (err, decoded) => {
      if (err) {
        return res.status(200).json({ authenticated: false, message: "Token invalid or expired" });
      }

      // Get user info based on userType cookie
      const userType = req.cookies?.userType;
      let user;

      try {
        if (!decoded?.id || !isUuid(decoded.id)) {
          return res.status(200).json({ authenticated: false, message: "Invalid user id." });
        }

        if (await authJwt.isTokenRevoked(decoded)) {
          return res.status(200).json({ authenticated: false, message: "Token invalid or expired" });
        }

        if (userType === 'student') {
          user = await studentRepository.findById(decoded.id);
        } else if (userType === 'company') {
          user = await companyRepository.findById(decoded.id);
        } else if (userType === 'admin') {
          user = await adminRepository.findById(decoded.id);
        }
      } catch (err) {
        console.error(err);
        return res.status(500).json({ authenticated: false, message: "Internal server error." });
      }

      if (!user) {
        return res.status(200).json({ authenticated: false });
      }

        return res.status(200).json({
        authenticated: true,
        userType: userType,
        user: {
          id: user.id,
          email: user.email,
          name: user.firstname ? `${user.firstname} ${user.lastname}` : user.name || 'Administrator'
        }
      });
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
      notifications: getNotificationPreferences(current.user.extra),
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

    const mergedExtra = applyNotificationPreferences(current.user.extra, patch);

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
      notifications: getNotificationPreferences(updated.extra),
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
      await refreshTokenRepository.deleteByUser(refreshToken.user_id);
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    // Get user based on userType
    let user;
    let userType;

    if (refreshToken.user_type === 'Student') {
      user = await studentRepository.findById(refreshToken.user_id);
      userType = 'student';
    } else if (refreshToken.user_type === 'Company') {
      user = await companyRepository.findById(refreshToken.user_id);
      userType = 'company';
    } else if (refreshToken.user_type === 'Admin') {
      user = await adminRepository.findById(refreshToken.user_id);
      userType = 'admin';
    }

    if (!user) {
      authJwt.clearAuthCookies(res);
      return res.sendStatus(401);
    }

    // Generate new access token
    const newAccessToken = jwt.sign(
      { email: user.email, id: user.id },
      config.secret,
      { expiresIn: "24h" }
    );

    // Rotate the refresh token. If another request already rotated it within the
    // grace window (concurrent refreshes), only re-issue the access token.
    const claimed = await refreshTokenRepository.markRotated(requestToken);
    if (claimed) {
      const newRefreshToken = await refreshTokenRepository.createToken(user.id, refreshToken.user_type);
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

// Logout - clear cookies and invalidate refresh token
exports.logout = async (req, res) => {
  const requestToken = req.cookies?.refreshToken || req.body?.refreshToken;

  try {
    // Clear all auth cookies
    authJwt.clearAuthCookies(res);

    // Delete refresh token from database if provided
    if (requestToken) {
      await refreshTokenRepository.deleteByToken(requestToken);
    }

    return res.status(200).json({ message: "Logged out successfully!" });
  } catch (err) {
    console.error("Logout failed:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ============================================
// Password reset
// ============================================

const FORGOT_PASSWORD_RESPONSE = {
  message: "If an account exists for this email, we've sent a link to reset its password.",
};

const RESET_ACCOUNTS = {
  student: {
    repository: () => studentRepository,
    userType: "Student",
    displayName: (user) => `${user.firstname} ${user.lastname}`.trim(),
  },
  company: {
    repository: () => companyRepository,
    userType: "Company",
    displayName: (user) => user.name,
  },
  admin: {
    repository: () => adminRepository,
    userType: "Admin",
    displayName: () => "Administrator",
  },
};

// Look up the account and, if it exists, issue a token and email the link.
const issuePasswordReset = async ({ email, type }) => {
  const account = RESET_ACCOUNTS[type];
  if (!account) return;

  const user = await account.repository().findByEmail(email);
  if (!user) return;

  const origin = getResetLinkOrigin();
  if (!origin) {
    console.error("Password reset: FRONTEND_URL/APP_URL is not configured; no link can be sent.");
    return;
  }

  const token = generateResetToken();
  await passwordResetRepository.createToken({
    userId: user.id,
    userType: account.userType,
    tokenHash: hashResetToken(token),
    expiresAt: getResetExpiry(),
  });

  await nodemailer.sendPasswordResetEmail({
    name: account.displayName(user) || "there",
    email: user.email,
    resetUrl: buildResetUrl(origin, token),
    ttlMinutes: getResetTtlMinutes(),
  });
};

// POST /api/auth/forgot-password
// Always answers 200 with the same body, and answers BEFORE looking anything
// up, so neither the response nor its timing reveals whether an account exists.
exports.forgotPassword = async (req, res) => {
  const { email, type } = req.body;
  res.status(200).send(FORGOT_PASSWORD_RESPONSE);

  try {
    await issuePasswordReset({ email, type });
  } catch (err) {
    console.error("Password reset request failed:", err.message || err);
  }
};

// POST /api/auth/reset-password
const INVALID_RESET_TOKEN = {
  code: "INVALID_RESET_TOKEN",
  message: "This password reset link is invalid or has expired.",
};

// A reset or change may not set the password the account already has.
// Signed in (change-password), the user has proven the current password, so
// saying why is safe.
const PASSWORD_REUSED = {
  code: "PASSWORD_REUSED",
  message: "Your new password must be different from your current password.",
};

// Reset flow: whoever holds the link has NOT proven the current password.
// Saying "that's your current password" would confirm a guess (and the link
// stays valid), so the rejection deliberately does not give the reason.
const RESET_PASSWORD_REJECTED = {
  code: "PASSWORD_REJECTED",
  message: "This password can't be used. Choose a different one.",
};

exports.resetPassword = async (req, res) => {
  try {
    const tokenHash = hashResetToken(req.body.token);

    // Check the link and the reuse rule BEFORE claiming the token, so a
    // rejected attempt leaves the link usable for another try.
    const pending = await passwordResetRepository.findValidToken(tokenHash);
    if (!pending) {
      return res.status(400).send(INVALID_RESET_TOKEN);
    }
    const currentHash = await passwordResetRepository.getPasswordHash(pending.user_id, pending.user_type);
    if (currentHash && (await bcrypt.compare(req.body.password, currentHash))) {
      return res.status(400).send(RESET_PASSWORD_REJECTED);
    }

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const redeemed = await passwordResetRepository.redeemToken({ tokenHash, passwordHash });
    if (!redeemed) {
      return res.status(400).send(INVALID_RESET_TOKEN);
    }

    // The caller's own cookies (if any) belong to a session that was just revoked.
    authJwt.clearAuthCookies(res);
    return res.status(200).send({ message: "Your password has been reset. You can now sign in." });
  } catch (err) {
    return serverError(res, err);
  }
};

// The refresh_tokens / password_reset_tokens spelling of each account type.
const STORED_USER_TYPES = { student: "Student", company: "Company", admin: "Admin" };

// POST /api/auth/change-password (signed in)
// Verifies the current password, sets the new one and ends every OTHER
// session. This browser gets a fresh session so the user stays signed in.
exports.changePassword = async (req, res) => {
  try {
    const current = await getCurrentUser({ id: req.id, preferredType: req.cookies?.userType });
    if (!current) {
      return res.status(401).send({ message: "Unauthorized!" });
    }
    const { type, user } = current;

    let matches = false;
    try {
      matches = await bcrypt.compare(req.body.currentPassword, user.password);
    } catch (compareError) {
      matches = false;
    }
    // 400, not 401: the session is fine, and a 401 would make the client
    // try a token refresh and sign the user out.
    if (!matches) {
      return res.status(400).send({
        code: "INVALID_CURRENT_PASSWORD",
        message: "Your current password is incorrect.",
      });
    }
    // The current password was just proven to be the stored one, so an equal
    // new password would leave the stored password unchanged.
    if (req.body.newPassword === req.body.currentPassword) {
      return res.status(400).send(PASSWORD_REUSED);
    }

    const storedType = STORED_USER_TYPES[type];
    const changedAt = await passwordResetRepository.changePassword({
      userId: user.id,
      userType: storedType,
      passwordHash: await bcrypt.hash(req.body.newPassword, 10),
    });
    if (!changedAt) {
      return res.status(404).send({ message: "User not found." });
    }

    // iat must not predate password_changed_at, or the new token would be
    // revoked on arrival. Pin it to at least that second (guards clock skew
    // between the app and the database).
    const iat = Math.max(
      Math.floor(Date.now() / 1000),
      Math.floor(new Date(changedAt).getTime() / 1000)
    );
    const accessToken = jwt.sign({ email: user.email, id: user.id, iat }, config.secret, {
      expiresIn: "24h",
    });
    const refreshToken = await refreshTokenRepository.createToken(user.id, storedType);
    authJwt.setAuthCookies(res, accessToken, refreshToken, type);

    return res.status(200).send({
      message: "Your password has been changed. You have been signed out on your other devices.",
    });
  } catch (err) {
    return serverError(res, err);
  }
};
