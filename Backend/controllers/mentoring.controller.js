const { mailRepository, mentoringRepository, studentRepository } = require("../repositories");
const notices = require("../helpers/mentoring-notices");
const { serverError } = require("../utils/http");

const FAILURES = {
  not_found: [404, "Conversation not found."],
  self: [400, "You can't ask yourself for mentoring."],
  unavailable: [409, "This mentor isn't taking requests any more."],
  full: [409, "This mentor has no free place right now."],
  duplicate: [409, "You already have a request or a conversation with this mentor."],
  too_many: [
    409,
    `You can have ${mentoringRepository.MAX_PENDING_REQUESTS} open requests at a time. Wait for an answer, or cancel one.`,
  ],
  closed: [409, "This conversation has changed. Reload the page to see its latest state."],
};

const sendFailure = (res, code) => {
  const [status, message] = FAILURES[code] || FAILURES.not_found;
  return res.status(status).send({ message, code });
};

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    serverError(res, err);
  }
};

const isAlumni = (student) => student?.type === "Alumni";

/** An admin who locks someone's mailbox also stops them writing here. */
exports.requireUnlocked = async (req, res, next) => {
  try {
    const policy = await mailRepository.getUserPolicy({ userId: req.id, userType: "student" });
    if (!policy?.sending_locked) return next();
    return res.status(403).send({
      message: "Your messaging access is locked. Please contact an administrator.",
      code: "locked",
    });
  } catch (err) {
    return serverError(res, err);
  }
};

exports.listMentors = handle(async (req, res) => {
  res.status(200).send(await mentoringRepository.listMentors(req.id, req.query));
});

exports.getMyProfile = handle(async (req, res) => {
  const [student, profile] = await Promise.all([
    studentRepository.findById(req.id),
    mentoringRepository.findProfile(req.id),
  ]);
  res.status(200).send({
    eligible: isAlumni(student),
    workAt: student?.work_at || null,
    promotion: student?.promotion || null,
    profile,
  });
});

exports.saveMyProfile = handle(async (req, res) => {
  const student = await studentRepository.findById(req.id);
  if (!isAlumni(student)) {
    return res.status(403).send({ message: "Only alumni can mentor.", code: "not_alumni" });
  }
  const { workAt, ...profile } = req.body;
  if (workAt && workAt !== student.work_at) {
    await studentRepository.updateStudent(req.id, { workAt });
  }
  const saved = await mentoringRepository.saveProfile(req.id, profile);
  return res.status(200).send({
    eligible: true,
    workAt: workAt || student.work_at || null,
    promotion: student.promotion || null,
    profile: saved,
  });
});

exports.listMentorships = handle(async (req, res) => {
  res.status(200).send(await mentoringRepository.listMentorships(req.id));
});

const sendThread = async (res, id, userId, status = 200) => {
  const thread = await mentoringRepository.openThread(id, userId);
  if (!thread) return sendFailure(res, "not_found");
  return res.status(status).send(thread);
};

exports.getThread = handle((req, res) => sendThread(res, req.params.id, req.id));

exports.createRequest = handle(async (req, res) => {
  const { mentorId, topic, message } = req.body;
  const result = await mentoringRepository.createRequest({ mentorId, menteeId: req.id, topic, message });
  if (result.error) return sendFailure(res, result.error);
  await notices.requested({ menteeId: req.id, mentorId, mentorshipId: result.id, message });
  return sendThread(res, result.id, req.id, 201);
});

exports.respond = handle(async (req, res) => {
  const { accept, message } = req.body;
  const result = await mentoringRepository.respond({ id: req.params.id, mentorId: req.id, accept, message });
  if (result.error) return sendFailure(res, result.error);
  await notices.answered({
    mentorId: req.id,
    menteeId: result.mentorship.mentee_id,
    mentorshipId: req.params.id,
    accepted: accept,
    message,
  });
  return sendThread(res, req.params.id, req.id);
});

exports.sendMessage = handle(async (req, res) => {
  const result = await mentoringRepository.sendMessage({
    id: req.params.id,
    senderId: req.id,
    body: req.body.body,
  });
  if (result.error) return sendFailure(res, result.error);
  // One notice per unread stretch, not one per message.
  if (result.firstUnread) {
    const { mentor_id: mentorId, mentee_id: menteeId } = result.mentorship;
    await notices.messaged({
      senderId: req.id,
      recipientId: mentorId === req.id ? menteeId : mentorId,
      mentorshipId: req.params.id,
      body: req.body.body,
    });
  }
  return sendThread(res, req.params.id, req.id, 201);
});

exports.close = handle(async (req, res) => {
  const result = await mentoringRepository.close({ id: req.params.id, userId: req.id });
  if (result.error) return sendFailure(res, result.error);
  return sendThread(res, req.params.id, req.id);
});
