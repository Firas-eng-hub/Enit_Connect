const express = require("express");
const router = express.Router();

const { authJwt, validation } = require("../middlewares");
const controller = require("../controllers/application.controller");

const { validate, schemas } = validation;
const student = [authJwt.verifyToken, authJwt.isStudent];
const company = [authJwt.verifyToken, authJwt.isCompany];
const byId = validate(schemas.uuidParam, "params");

// Student: my applications, with their full history
router.get("/", student, controller.listMine);
router.post("/:id/withdraw", student, byId, validate(schemas.optionalMessage), controller.withdraw);
// Student: pick an interview time ({ slot }) or ask for others ({ message })
router.post("/interviews/:id/respond", student, byId, validate(schemas.interviewResponse), controller.respondToInterview);

// Company: applications of one offer, and every step it can take
router.get("/offer/:id", company, byId, controller.listForOffer);
router.post("/:id/viewed", company, byId, controller.markViewed);
router.patch("/:id/status", company, byId, validate(schemas.applicationStatus), controller.changeStatus);
router.post("/:id/interviews", company, byId, validate(schemas.interviewProposal), controller.proposeInterview);
router.post("/interviews/:id/cancel", company, byId, validate(schemas.optionalMessage), controller.cancelInterview);

// Either party: calendar file of a confirmed interview
router.get("/interviews/:id/calendar.ics", authJwt.verifyAccount, byId, controller.interviewCalendar);

module.exports = router;
