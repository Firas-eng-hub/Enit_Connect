const { notificationRepository } = require("../repositories");
const nodemailer = require("../config/nodemailer.config");
const { parseJson } = require("../utils/validation");

const appUrl = (path) => `${(process.env.FRONTEND_URL || "http://localhost:4200").replace(/\/$/, "")}${path}`;

const wantsEmail = (extra) =>
  parseJson(extra, {})?.preferences?.notifications?.emailNotifications !== false;

// Emails have no viewer time zone, so times are given in Tunis time and say so.
const formatSlot = (value) =>
  `${new Date(value).toLocaleString("en-GB", {
    timeZone: "Africa/Tunis",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })} (Tunis time)`;

/**
 * Store an in-app notification. `key` and `params` let the app show it in the reader's
 * language (i18n namespace notifications.events); title and message are the English fallback.
 * Never throws: a failed notification must not undo the action it reports.
 */
const notify = async ({ recipientType, recipientId, key, params = {}, title, message, type = "info", link }) => {
  if (!recipientId) return;
  try {
    await notificationRepository.createNotification({
      recipientType,
      recipientId,
      title,
      message,
      type,
      extra: { key, params, link },
    });
  } catch (err) {
    console.warn("Notification failed:", err.message || err);
  }
};

const email = ({ recipient, ...notice }) => {
  if (!recipient?.email || !wantsEmail(recipient.extra)) return;
  return nodemailer.sendNotice({
    to: recipient.email,
    footer: "You can turn these emails off in your ENIT Connect settings.",
    ...notice,
  });
};

module.exports = { appUrl, email, formatSlot, notify };
