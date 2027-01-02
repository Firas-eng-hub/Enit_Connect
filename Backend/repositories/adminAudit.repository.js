const db = require("../db");

const KEEP_DAYS = 365;

const record = async ({ adminId, action, details = {}, ip = null }) => {
  await db.query("INSERT INTO admin_audit_logs (admin_id, action, details, ip) VALUES ($1,$2,$3,$4)", [
    adminId,
    action,
    JSON.stringify(details),
    ip,
  ]);
};

const prune = () => db.query(`DELETE FROM admin_audit_logs WHERE created_at < now() - interval '${KEEP_DAYS} days'`);

module.exports = { prune, record };
