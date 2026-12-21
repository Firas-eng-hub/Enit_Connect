const {
  applicationRepository,
  applicationViewRepository,
  offerRepository,
} = require("../repositories");
const notices = require("../helpers/application-notices");
const { serverError } = require("../utils/http");
const { buildEvent } = require("../utils/ics");

// Repository result codes to HTTP answers. `code` lets the app show its own translated text.
const FAILURES = {
  not_found: [404, "Application not found."],
  withdrawn: [409, "The applicant withdrew this application."],
  unchanged: [409, "The application is already at this stage."],
  closed: [409, "This can't be changed any more. Reload the page to see the latest state."],
  unknown_slot: [400, "That time wasn't offered. Reload the page and pick another one."],
  past_slot: [400, "That time has already passed. Pick another one."],
};

const sendFailure = (res, code) => {
  const [status, message] = FAILURES[code] || FAILURES.not_found;
  return res.status(status).send({ message, code });
};

const sendForStudent = async (res, candidacyId, studentId) =>
  res.status(200).send(await applicationViewRepository.findForStudent(candidacyId, studentId));

const sendForCompany = async (res, candidacyId, companyId) =>
  res.status(200).send(await applicationViewRepository.findForCompany(candidacyId, companyId));

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    serverError(res, err);
  }
};

// ---- Student ----

exports.listMine = handle(async (req, res) => {
  res.status(200).send(await applicationViewRepository.listForStudent(req.id));
});

exports.withdraw = handle(async (req, res) => {
  const result = await applicationRepository.withdraw({
    candidacyId: req.params.id,
    studentId: req.id,
    message: req.body.message,
  });
  if (result.error) return sendFailure(res, result.error);
  await notices.withdrawn(req.params.id);
  return sendForStudent(res, req.params.id, req.id);
});

exports.respondToInterview = handle(async (req, res) => {
  const interviewId = req.params.id;
  const { slot, message } = req.body;
  const result = slot
    ? await applicationRepository.confirmInterview({ interviewId, studentId: req.id, slot })
    : await applicationRepository.declineInterview({ interviewId, studentId: req.id, message });
  if (result.error) return sendFailure(res, result.error);

  if (slot) await notices.interviewConfirmed(result.application.id, result.interview);
  else await notices.interviewDeclined(result.application.id, message);
  return sendForStudent(res, result.application.id, req.id);
});

// ---- Company ----

exports.listForOffer = handle(async (req, res) => {
  const offer = await offerRepository.findById(req.params.id);
  if (!offer || String(offer.company_id) !== String(req.id)) {
    return res.status(404).send({ message: "Offer not found." });
  }
  const applications = await applicationViewRepository.listForOffer(offer.id);
  return res.status(200).send({
    offer: {
      id: offer.id,
      title: offer.title,
      type: offer.type,
      start: offer.start_date,
      end: offer.end_date,
      createdAt: offer.created_at,
    },
    applications,
  });
});

exports.markViewed = handle(async (req, res) => {
  const result = await applicationRepository.markViewed({ candidacyId: req.params.id, companyId: req.id });
  if (result.error) return sendFailure(res, result.error);
  if (result.changed) await notices.viewed(req.params.id);
  return sendForCompany(res, req.params.id, req.id);
});

exports.changeStatus = handle(async (req, res) => {
  const { status, message } = req.body;
  const result = await applicationRepository.changeStatus({
    candidacyId: req.params.id,
    companyId: req.id,
    status,
    message,
  });
  if (result.error) return sendFailure(res, result.error);
  await notices.statusChanged(req.params.id, status, message);
  return sendForCompany(res, req.params.id, req.id);
});

exports.proposeInterview = handle(async (req, res) => {
  const slots = [...new Set(req.body.slots.map((slot) => new Date(slot).toISOString()))].sort();
  const result = await applicationRepository.proposeInterview({
    candidacyId: req.params.id,
    companyId: req.id,
    mode: req.body.mode,
    location: req.body.location,
    note: req.body.note,
    durationMinutes: req.body.durationMinutes,
    slots,
  });
  if (result.error) return sendFailure(res, result.error);
  await notices.interviewProposed(req.params.id, result.interview, slots);
  return sendForCompany(res, req.params.id, req.id);
});

exports.cancelInterview = handle(async (req, res) => {
  const result = await applicationRepository.cancelInterview({
    interviewId: req.params.id,
    companyId: req.id,
    message: req.body.message,
  });
  if (result.error) return sendFailure(res, result.error);
  await notices.interviewCancelled(result.application.id, req.body.message);
  return sendForCompany(res, result.application.id, req.id);
});

// ---- Both ----

exports.interviewCalendar = handle(async (req, res) => {
  const interview = await applicationRepository.findInterviewForParty(req.params.id, req.id);
  if (!interview || interview.status !== "confirmed") {
    return res.status(404).send({ message: "Interview not found." });
  }
  const applicant = `${interview.student_firstname || ""} ${interview.student_lastname || ""}`.trim();
  const file = buildEvent({
    uid: interview.id,
    start: interview.chosen_slot,
    durationMinutes: interview.duration_minutes,
    summary: `Interview: ${interview.offer_title}, ${[interview.company_name, applicant].filter(Boolean).join(" / ")}`,
    description: interview.note,
    location: interview.location,
  });
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="interview.ics"');
  return res.status(200).send(file);
});
