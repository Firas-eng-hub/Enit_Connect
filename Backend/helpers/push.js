const webpush = require("web-push");
const pushSubscriptions = require("../repositories/pushSubscription.repository");
const { mutedTopics, readPreferences } = require("../utils/notification-preferences");

/**
 * Notifications on phones and computers, also while the site is closed (Web Push). The browser
 * makers deliver them free of charge. Off until the VAPID keys are set (see .env.example).
 */
const PAGE = 500;
const AT_ONCE = 50;
const SEND_OPTIONS = { TTL: 24 * 60 * 60, timeout: 10000 };

const settings = () => {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT, EMAIL_USER } = process.env;
  const subject = VAPID_SUBJECT || (EMAIL_USER && `mailto:${EMAIL_USER}`);
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
};
const publicKey = () => settings()?.publicKey || null;

// The server posts to the address a browser gives it, so only the real push services are
// accepted. Anything else could be used to reach internal machines.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^jmt17\.google\.com$/, // Chromium without Google services
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
];
const isPushEndpoint = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
};

// The service worker shows the text in the reader's language from `key` and `params`.
// Push messages are limited to about 4 KB.
const payloadOf = ({ id, title, message, extra }) => {
  const data = typeof extra === "string" ? JSON.parse(extra) : extra || {};
  const short = (value) => String(value ?? "").slice(0, 300);
  const params = Object.fromEntries(Object.entries(data.params || {}).map(([name, value]) => [name, short(value)]));
  return JSON.stringify({ id, title: short(title), message: short(message), key: data.key, params, link: data.link });
};

/** Sends to each target and forgets the browsers that no longer want notifications. */
const send = async (targets) => {
  const vapidDetails = settings();
  const gone = [];
  for (let i = 0; i < targets.length; i += AT_ONCE) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(
      targets.slice(i, i + AT_ONCE).map(async ({ subscription: { endpoint, p256dh, auth }, payload }) => {
        try {
          await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, { ...SEND_OPTIONS, vapidDetails });
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) gone.push(endpoint);
          else console.warn("Push notification failed:", err.statusCode || err.message);
        }
      })
    );
  }
  if (gone.length) await pushSubscriptions.removeEndpoints(gone);
};

const allowsPush = (type, account) => readPreferences(type, account).pushNotifications;

/** Personal notifications, as stored rows. Never throws. */
const deliver = async (rows) => {
  if (!settings() || !rows.length) return;
  try {
    for (const type of new Set(rows.map((row) => row.recipient_type))) {
      const mine = rows.filter((row) => row.recipient_type === type);
      // eslint-disable-next-line no-await-in-loop
      const subscriptions = await pushSubscriptions.listForRecipients(type, [...new Set(mine.map((row) => row.recipient_id))]);
      const targets = mine.flatMap((row) =>
        subscriptions
          .filter((entry) => entry.recipient_id === row.recipient_id && allowsPush(type, entry))
          .map((subscription) => ({ subscription, payload: payloadOf(row) }))
      );
      // eslint-disable-next-line no-await-in-loop
      await send(targets);
    }
  } catch (err) {
    console.warn("Push delivery failed:", err.message || err);
  }
};

/** An announcement, to everyone in its audience who follows its topic. Never throws. */
const announce = async (announcement, except = []) => {
  if (!settings()) return;
  const { audience, topic } = announcement;
  const payload = payloadOf(announcement);
  const skipped = new Set(except);
  try {
    let after = null;
    let page;
    do {
      // eslint-disable-next-line no-await-in-loop
      page = await pushSubscriptions.listPage(audience, after, PAGE);
      after = page[page.length - 1]?.id;
      const wanted = page.filter((entry) => !skipped.has(entry.recipient_id) && allowsPush(audience, entry) && !mutedTopics(audience, entry).includes(topic));
      // eslint-disable-next-line no-await-in-loop
      await send(wanted.map((subscription) => ({ subscription, payload })));
    } while (page.length === PAGE);
  } catch (err) {
    console.warn("Push announcement failed:", err.message || err);
  }
};

module.exports = { announce, deliver, isPushEndpoint, publicKey };
