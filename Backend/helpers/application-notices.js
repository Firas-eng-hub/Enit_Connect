const { applicationRepository } = require("../repositories");
const { buildEvent } = require("../utils/ics");
const { appUrl, email, formatSlot, notify } = require("./notices");

// Who hears about each step of an application, and how. In-app notifications always;
// emails only for steps that need an answer or change the outcome.

const MODES = { video: "Video call", onsite: "On site", phone: "Phone call" };

const load = async (candidacyId) => {
  const row = await applicationRepository.findParties(candidacyId);
  if (!row) return null;
  return {
    offer: row.offer_title,
    company: row.company_name || "The company",
    student: `${row.student_firstname || "A student"} ${row.student_lastname || ""}`.trim(),
    studentRecipient: { id: row.student_id, email: row.student_email, extra: row.student_extra, name: row.student_firstname },
    companyRecipient: { id: row.company_id, email: row.company_email, extra: row.company_extra, name: row.company_name },
    studentPath: `/user/applications?a=${row.id}`,
    companyPath: `/company/candidacies/${row.offer_id}?a=${row.id}`,
  };
};

const toStudent = (ctx, { key, title, message, type }) =>
  notify({
    recipientType: "student",
    recipientId: ctx.studentRecipient.id,
    key,
    params: { offer: ctx.offer, company: ctx.company },
    title,
    message,
    type,
    link: ctx.studentPath,
  });

const toCompany = (ctx, { key, title, message, type }) =>
  notify({
    recipientType: "company",
    recipientId: ctx.companyRecipient.id,
    key,
    params: { offer: ctx.offer, student: ctx.student },
    title,
    message,
    type,
    link: ctx.companyPath,
  });

const emailStudent = (ctx, notice) =>
  email({
    recipient: ctx.studentRecipient,
    action: { label: "Open my application", url: appUrl(ctx.studentPath) },
    ...notice,
  });

const emailCompany = (ctx, notice) =>
  email({
    recipient: ctx.companyRecipient,
    action: { label: "Open the application", url: appUrl(ctx.companyPath) },
    ...notice,
  });

const withContext = (fn) => async (candidacyId, ...args) => {
  try {
    const ctx = await load(candidacyId);
    if (ctx) await fn(ctx, ...args);
  } catch (err) {
    console.warn("Application notice failed:", err.message || err);
  }
};

const interviewDetails = (interview) =>
  [
    { label: "Format", value: MODES[interview.mode] || interview.mode },
    { label: "Length", value: `${interview.duration_minutes} minutes` },
    interview.location ? { label: interview.mode === "video" ? "Link" : "Where", value: interview.location } : null,
  ].filter(Boolean);

exports.applied = withContext(async (ctx) => {
  await toStudent(ctx, {
    key: "applied",
    title: "Application sent",
    message: `Your application for "${ctx.offer}" is on its way to ${ctx.company}.`,
    type: "success",
  });
  await toCompany(ctx, {
    key: "newApplication",
    title: "New application",
    message: `${ctx.student} applied for "${ctx.offer}".`,
    type: "info",
  });
});

exports.viewed = withContext((ctx) =>
  toStudent(ctx, {
    key: "viewed",
    title: "Your application was opened",
    message: `${ctx.company} is reading your application for "${ctx.offer}".`,
    type: "info",
  })
);

const STATUS_NOTICES = {
  reviewing: {
    title: "Back in review",
    message: (ctx) => `${ctx.company} is reviewing your application for "${ctx.offer}".`,
    type: "info",
  },
  shortlisted: {
    title: "You're on the shortlist",
    message: (ctx) => `${ctx.company} shortlisted you for "${ctx.offer}".`,
    type: "success",
    email: true,
  },
  interview: {
    title: "Interview stage",
    message: (ctx) => `${ctx.company} moved your application for "${ctx.offer}" to interviews.`,
    type: "success",
    email: true,
  },
  accepted: {
    title: "You got an offer",
    message: (ctx) => `${ctx.company} accepted your application for "${ctx.offer}".`,
    type: "success",
    email: true,
  },
  rejected: {
    title: "Application closed",
    message: (ctx) => `${ctx.company} won't take your application for "${ctx.offer}" further.`,
    type: "warning",
    email: true,
  },
};

exports.statusChanged = withContext(async (ctx, status, message) => {
  const notice = STATUS_NOTICES[status];
  if (!notice) return;
  await toStudent(ctx, { key: status, title: notice.title, message: notice.message(ctx), type: notice.type });
  if (notice.email) {
    emailStudent(ctx, {
      subject: `${notice.title}: ${ctx.offer}`,
      heading: notice.title,
      paragraphs: [notice.message(ctx)],
      quote: message,
    });
  }
});

exports.withdrawn = withContext((ctx) =>
  toCompany(ctx, {
    key: "withdrawn",
    title: "Application withdrawn",
    message: `${ctx.student} withdrew their application for "${ctx.offer}".`,
    type: "warning",
  })
);

exports.interviewProposed = withContext(async (ctx, interview, slots) => {
  await toStudent(ctx, {
    key: "interviewProposed",
    title: "Pick an interview time",
    message: `${ctx.company} wants to interview you for "${ctx.offer}".`,
    type: "success",
  });
  emailStudent(ctx, {
    subject: `Pick an interview time: ${ctx.offer}`,
    heading: `${ctx.company} wants to interview you`,
    paragraphs: [`Choose one of these times for "${ctx.offer}".`],
    details: [
      ...slots.map((slot, index) => ({ label: `Option ${index + 1}`, value: formatSlot(slot) })),
      ...interviewDetails(interview),
    ],
    quote: interview.note,
    action: { label: "Choose a time", url: appUrl(ctx.studentPath) },
  });
});

const calendarFile = (ctx, interview, summary) => [
  {
    filename: "interview.ics",
    contentType: "text/calendar; charset=utf-8",
    content: buildEvent({
      uid: interview.id,
      start: interview.chosen_slot,
      durationMinutes: interview.duration_minutes,
      summary,
      description: interview.note,
      location: interview.location,
    }),
  },
];

exports.interviewConfirmed = withContext(async (ctx, interview) => {
  const when = formatSlot(interview.chosen_slot);
  await toCompany(ctx, {
    key: "interviewConfirmed",
    title: "Interview confirmed",
    message: `${ctx.student} picked a time for "${ctx.offer}".`,
    type: "success",
  });
  const details = [{ label: "When", value: when }, ...interviewDetails(interview)];
  emailCompany(ctx, {
    subject: `Interview confirmed with ${ctx.student}`,
    heading: `${ctx.student} confirmed the interview`,
    paragraphs: [`The interview for "${ctx.offer}" is set. The attached file adds it to your calendar.`],
    details,
    attachments: calendarFile(ctx, interview, `Interview: ${ctx.student}, ${ctx.offer}`),
  });
  emailStudent(ctx, {
    subject: `Your interview with ${ctx.company} is confirmed`,
    heading: "Your interview is confirmed",
    paragraphs: [`${ctx.company} expects you for "${ctx.offer}". The attached file adds it to your calendar.`],
    details,
    attachments: calendarFile(ctx, interview, `Interview with ${ctx.company}: ${ctx.offer}`),
  });
});

exports.interviewDeclined = withContext(async (ctx, message) => {
  await toCompany(ctx, {
    key: "interviewDeclined",
    title: "New interview times needed",
    message: `${ctx.student} can't make the interview times for "${ctx.offer}".`,
    type: "warning",
  });
  emailCompany(ctx, {
    subject: `${ctx.student} needs other interview times`,
    heading: "New interview times needed",
    paragraphs: [`${ctx.student} can't make the times you offered for "${ctx.offer}".`],
    quote: message,
    action: { label: "Offer other times", url: appUrl(ctx.companyPath) },
  });
});

exports.interviewCancelled = withContext(async (ctx, message) => {
  await toStudent(ctx, {
    key: "interviewCancelled",
    title: "Interview cancelled",
    message: `${ctx.company} cancelled the interview for "${ctx.offer}".`,
    type: "warning",
  });
  emailStudent(ctx, {
    subject: `Interview cancelled: ${ctx.offer}`,
    heading: "Your interview was cancelled",
    paragraphs: [`${ctx.company} cancelled the interview for "${ctx.offer}". Your application stays open.`],
    quote: message,
  });
});
