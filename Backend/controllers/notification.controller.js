const { serverError } = require("../utils/http");
const { announcementRepository, notificationRepository, pushSubscriptionRepository } = require("../repositories");
const { mutedTopics } = require("../utils/notification-preferences");
const { isUuid } = require("../utils/validation");
const push = require("../helpers/push");
const sseManager = require("../helpers/sse.manager");

/**
 * A person's list is their own notifications plus the announcements to their audience. Admins
 * get no announcements. `req.account` is the row loaded by the role guard.
 */
const readerOf = (type, req) =>
  type === "admin"
    ? null
    : { type, id: req.id, joinedAt: req.account?.created_at, muted: mutedTopics(type, req.account) };

const handle = (action) => (type) => async (req, res) => {
  try {
    await action({ type, req, res, reader: readerOf(type, req) });
  } catch (err) {
    serverError(res, err);
  }
};

const list = handle(async ({ type, req, res, reader }) => {
  const limit = Number.parseInt(req.query.limit, 10);
  const wanted = limit > 0 ? limit : null;
  const [personal, announced] = await Promise.all([
    notificationRepository.listByRecipient(type, req.id, wanted),
    reader ? announcementRepository.listFor(reader) : [],
  ]);
  const all = [...personal, ...announced].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  res.status(200).send((wanted ? all.slice(0, wanted) : all).map(notificationRepository.mapNotificationRow));
});

const unreadCount = handle(async ({ type, req, res, reader }) => {
  const [personal, announced] = await Promise.all([
    notificationRepository.countUnread(type, req.id),
    reader ? announcementRepository.countUnread(reader) : 0,
  ]);
  res.status(200).send({ count: personal + announced });
});

const markRead = handle(async ({ type, req, res, reader }) => {
  const { id } = req.params;
  if (!isUuid(id)) return res.status(404).send({ message: "Notification not found." });
  const result = await notificationRepository.markRead(id, type, req.id);
  if (!result.updated && !(reader && (await announcementRepository.settle(reader, { id })))) {
    return res.status(404).send({ message: "Notification not found." });
  }
  return res.status(200).send({
    message: result.deleted ? "Notification read and removed." : "Notification updated.",
    deleted: result.deleted,
  });
});

const markAllRead = handle(async ({ type, req, res, reader }) => {
  const summary = await notificationRepository.markAllRead(type, req.id);
  const announced = reader ? await announcementRepository.settle(reader) : 0;
  res.status(200).send({
    message: "Notifications updated.",
    deletedCount: summary.deletedCount || 0,
    updatedCount: (summary.updatedCount || 0) + announced,
  });
});

const remove = handle(async ({ type, req, res, reader }) => {
  const { id } = req.params;
  const deleted =
    isUuid(id) &&
    ((await notificationRepository.deleteNotification(id, type, req.id)) ||
      (reader && (await announcementRepository.settle(reader, { id, dismissed: true }))));
  if (!deleted) return res.status(404).send({ message: "Notification not found." });
  return res.status(200).send({ message: "Notification deleted." });
});

const removeAll = handle(async ({ type, req, res, reader }) => {
  await notificationRepository.deleteAll(type, req.id);
  if (reader) await announcementRepository.settle(reader, { dismissed: true });
  res.status(200).send({ message: "Notifications deleted." });
});

const pushKey = handle(async ({ res }) => {
  res.status(200).send({ key: push.publicKey() });
});

const pushSubscribe = handle(async ({ type, req, res }) => {
  const { endpoint, keys } = req.body;
  if (!push.publicKey()) return res.status(503).send({ message: "Push notifications are not set up." });
  if (!push.isPushEndpoint(endpoint)) return res.status(400).send({ message: "Unknown push service." });
  await pushSubscriptionRepository.save({ recipientType: type, recipientId: req.id, endpoint, ...keys });
  return res.status(201).send({ message: "This device will receive notifications." });
});

const pushUnsubscribe = handle(async ({ type, req, res }) => {
  await pushSubscriptionRepository.remove({ recipientType: type, recipientId: req.id, endpoint: req.body.endpoint });
  res.status(200).send({ message: "This device will no longer receive notifications." });
});

// SSE subscription
const subscribe = (recipientType) => (req, res) => {
  sseManager.addClient(req.id, recipientType, res);

  const heartbeat = setInterval(() => {
    try {
      res.write(":heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 30000);

  req.on("close", () => {
    clearInterval(heartbeat);
  });
};


/** The handlers of one role, mounted by routes/notification.routes.js. */
module.exports = (type) => ({
  list: list(type),
  unreadCount: unreadCount(type),
  markRead: markRead(type),
  markAllRead: markAllRead(type),
  remove: remove(type),
  removeAll: removeAll(type),
  pushKey: pushKey(type),
  pushSubscribe: pushSubscribe(type),
  pushUnsubscribe: pushUnsubscribe(type),
  subscribe: subscribe(type),
});
