const { studentRepository } = require("../repositories");
const { appUrl, email, notify } = require("./notices");

// Notifications and emails for mentoring. Both sides are student accounts.

const fullName = (row) => `${row.firstname} ${row.lastname}`.trim();

const send = async ({ fromId, toId, mentorshipId, build }) => {
  try {
    const [from, to] = await Promise.all([studentRepository.findById(fromId), studentRepository.findById(toId)]);
    if (!from || !to) return;
    const path = `/user/mentoring?m=${mentorshipId}`;
    const { key, title, message, type, quote, actionLabel } = build(fullName(from));
    await notify({
      recipientType: "student",
      recipientId: to.id,
      key,
      params: { name: fullName(from) },
      title,
      message,
      type,
      link: path,
    });
    email({
      recipient: to,
      subject: title,
      heading: title,
      paragraphs: [message],
      quote,
      action: { label: actionLabel, url: appUrl(path) },
    });
  } catch (err) {
    console.warn("Mentoring notice failed:", err.message || err);
  }
};

exports.requested = ({ menteeId, mentorId, mentorshipId, message }) =>
  send({
    fromId: menteeId,
    toId: mentorId,
    mentorshipId,
    build: (name) => ({
      key: "mentoringRequested",
      title: `${name} asks for your advice`,
      message: `${name} would like you as a mentor. Accept or decline when you're ready.`,
      type: "info",
      quote: message,
      actionLabel: "Read the request",
    }),
  });

exports.answered = ({ mentorId, menteeId, mentorshipId, accepted, message }) =>
  send({
    fromId: mentorId,
    toId: menteeId,
    mentorshipId,
    build: (name) =>
      accepted
        ? {
            key: "mentoringAccepted",
            title: `${name} is now your mentor`,
            message: `${name} accepted your request. You can write to each other now.`,
            type: "success",
            quote: message,
            actionLabel: "Open the conversation",
          }
        : {
            key: "mentoringDeclined",
            title: `${name} can't mentor you right now`,
            message: `${name} declined your request. Other alumni are available.`,
            type: "warning",
            quote: message,
            actionLabel: "See your requests",
          },
  });

exports.messaged = ({ senderId, recipientId, mentorshipId, body }) =>
  send({
    fromId: senderId,
    toId: recipientId,
    mentorshipId,
    build: (name) => ({
      key: "mentoringMessage",
      title: `New message from ${name}`,
      message: `${name} wrote to you in your mentoring conversation.`,
      type: "info",
      quote: body.length > 400 ? `${body.slice(0, 400)}…` : body,
      actionLabel: "Reply",
    }),
  });
