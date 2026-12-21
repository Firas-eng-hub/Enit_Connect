const express = require("express");
const router = express.Router();

const { authJwt, validation } = require("../middlewares");
const { mentoringRequestLimiter, mentoringMessageLimiter } = require("../middlewares/rateLimiters");
const controller = require("../controllers/mentoring.controller");

const { validate, schemas } = validation;
const byId = validate(schemas.uuidParam, "params");

// Students and alumni share the student account type; what a person may do follows from the data.
router.use(authJwt.verifyToken, authJwt.isStudent);

// Mentor directory and my own mentor profile (alumni only)
router.get("/mentors", validate(schemas.mentorQuery, "query"), controller.listMentors);
router.get("/profile", controller.getMyProfile);
router.put("/profile", validate(schemas.mentorProfile), controller.saveMyProfile);

// Requests and conversations, as mentee or mentor
router.get("/requests", controller.listMentorships);
router.post(
  "/requests",
  mentoringRequestLimiter,
  controller.requireUnlocked,
  validate(schemas.mentoringRequest),
  controller.createRequest
);
router.get("/requests/:id", byId, controller.getThread);
router.post("/requests/:id/respond", controller.requireUnlocked, byId, validate(schemas.mentoringAnswer), controller.respond);
router.post(
  "/requests/:id/messages",
  mentoringMessageLimiter,
  controller.requireUnlocked,
  byId,
  validate(schemas.mentoringMessage),
  controller.sendMessage
);
router.post("/requests/:id/close", byId, controller.close);

module.exports = router;
