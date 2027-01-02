const { adminAuditRepository } = require("../repositories");
const { runInBackground } = require("../utils/background");

const MAX_IDS = 200;

const idsIn = (body) => {
  const list = body?.deleteArray || body?.ids;
  return Array.isArray(list) ? list.slice(0, MAX_IDS).map((item) => String(item?.id || item).slice(0, 64)) : undefined;
};

/** Store one line about what an admin did. Never fails the request. */
const recordAdminAction = (req, adminId, action, details = {}) =>
  runInBackground(
    adminAuditRepository
      .record({ adminId, action, details, ip: req.ip })
      .catch((err) => console.error("Admin audit log failed:", err.message || err))
  );

/**
 * Called by the admin guard: logs every change that went through. It keeps which fields were sent,
 * never their values, so no password or message ends up in the log.
 */
const auditAdminRequest = (req, res) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    recordAdminAction(req, req.id, `${req.method} ${req.baseUrl}${req.route?.path || ""}`, {
      params: req.params,
      ids: idsIn(req.body),
      fields: Object.keys(req.body || {}).slice(0, 50),
    });
  });
};

module.exports = { auditAdminRequest, recordAdminAction };
