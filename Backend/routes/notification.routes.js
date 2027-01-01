const express = require("express");
const { authJwt, validation } = require("../middlewares");
const notificationController = require("../controllers/notification.controller");

/** The same notification routes for every role, mounted under /api/<role>/notifications. */
module.exports = (type, roleGuard) => {
  const router = express.Router();
  const notifications = notificationController(type);
  router.use(authJwt.verifyToken, roleGuard);

  router.get("/", notifications.list);
  router.delete("/", notifications.removeAll);
  router.get("/unread-count", notifications.unreadCount);
  router.patch("/read-all", notifications.markAllRead);
  // SSE real-time notification stream
  router.get("/subscribe", notifications.subscribe);

  router.get("/push", notifications.pushKey);
  router.post("/push", validation.validate(validation.schemas.pushSubscription), notifications.pushSubscribe);
  router.delete("/push", validation.validate(validation.schemas.pushEndpoint), notifications.pushUnsubscribe);

  router.patch("/:id/read", notifications.markRead);
  router.delete("/:id", notifications.remove);
  return router;
};
