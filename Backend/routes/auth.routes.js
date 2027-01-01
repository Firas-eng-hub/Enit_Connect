const express = require("express");
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require("../controllers/auth.controller");
const { authJwt, validation } = require("../middlewares");
const passwordController = require("../controllers/password.controller");
const { changePasswordLimiter, forgotPasswordLimiter, resetPasswordLimiter } = require("../middlewares/rateLimiters");

// Rate limiter for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // 30 requests per window
  message: 'Too many auth requests, please try again later.',
});

// Check authentication status (for frontend guards)
router.get("/check", authController.checkAuth);

// Notification/system preferences
router.get("/preferences", authJwt.verifyAccount, authController.getPreferences);
router.patch(
  "/preferences",
  authJwt.verifyAccount,
  validation.validate(validation.schemas.authPreferences),
  authController.updatePreferences
);

// Refresh access token
router.post("/refresh", authLimiter, authController.refreshToken);

// Logout (clear cookies and invalidate refresh token)
router.post("/logout", authController.logout);

// Password reset by emailed code, for every account type
router.post(
  "/password/forgot",
  forgotPasswordLimiter,
  validation.validate(validation.schemas.passwordForgot),
  passwordController.forgotPassword
);
router.post(
  "/password/reset",
  resetPasswordLimiter,
  validation.validate(validation.schemas.passwordReset),
  passwordController.resetPassword
);
// Password change by a signed-in account
router.post(
  "/password/change",
  authJwt.verifyAccount,
  changePasswordLimiter,
  validation.validate(validation.schemas.passwordChange),
  passwordController.changePassword
);

module.exports = router;
