const { adminAuditRepository, reminderRepository, savedSearchRepository } = require("../repositories");
const { scanAgain } = require("./document-scan");
const { shortTime, tunisDay, tunisHour } = require("../utils/days");
const { appUrl, email, formatSlot, notify } = require("./notices");
const { offerLink } = require("./offer-notices");

/**
 * The daily reminders: interviews, unanswered interview times, last days to apply, and one
 * email with the saved-search alerts nobody opened. Started by Vercel's daily cron
 * (routes/cron.routes.js) or by the timer below on a normal server.
 */
const CLOSING_DAYS = 3;
// The mailbox that sends also carries sign-up and password codes and has a daily limit.
const MAX_ALERT_EMAILS = 150;
const EMAILS_AT_ONCE = 5;

const withParties = (rows) =>
  rows.map((row) => ({
    ...row,
    student: { id: row.student_id, email: row.student_email, extra: row.student_extra },
    company: { id: row.company_id, email: row.company_email, extra: row.company_extra },
    studentPath: `/user/applications?a=${row.candidacy_id}`,
    companyPath: `/company/candidacies/${row.offer_id}?a=${row.candidacy_id}`,
  }));

const interviewsSoon = async () => {
  const interviews = withParties(await reminderRepository.listInterviewsSoon());
  const entries = interviews.flatMap((interview) =>
    ["student", "company"].map((side) => ({
      // A new time is a new reminder.
      subject: `${interview.id}:${new Date(interview.chosen_slot).toISOString()}`,
      recipientId: interview[side].id,
      interview,
      side,
    }))
  );
  const due = await reminderRepository.claim("interview", entries);
  for (const { interview, side } of due) {
    const forStudent = side === "student";
    const other = forStudent ? interview.company_name : interview.student_name;
    const path = forStudent ? interview.studentPath : interview.companyPath;
    const title = `Interview with ${other}`;
    // eslint-disable-next-line no-await-in-loop
    await notify({
      recipientType: side,
      recipientId: interview[side].id,
      key: "interviewSoon",
      params: { name: other, offer: interview.offer_title, when: shortTime(interview.chosen_slot) },
      title,
      message: `${shortTime(interview.chosen_slot)} (Tunis time), for "${interview.offer_title}".`,
      link: path,
    });
    email({
      recipient: interview[side],
      subject: `Reminder: ${title}`,
      heading: title,
      paragraphs: [`Your interview for "${interview.offer_title}" is coming up.`],
      details: [
        { label: "When", value: formatSlot(interview.chosen_slot) },
        interview.location ? { label: interview.mode === "video" ? "Link" : "Where", value: interview.location } : null,
      ].filter(Boolean),
      action: { label: "Open the application", url: appUrl(path) },
    });
  }
  return due.length;
};

const unansweredInterviews = async () => {
  const interviews = withParties(await reminderRepository.listUnansweredInterviews());
  const due = await reminderRepository.claim(
    "interview-answer",
    interviews.map((interview) => ({ subject: interview.id, recipientId: interview.student.id, interview }))
  );
  for (const { interview } of due) {
    const message = `${interview.company_name} is waiting for your answer about "${interview.offer_title}".`;
    // eslint-disable-next-line no-await-in-loop
    await notify({
      recipientType: "student",
      recipientId: interview.student.id,
      key: "interviewWaiting",
      params: { company: interview.company_name, offer: interview.offer_title },
      title: "Pick an interview time",
      message,
      type: "warning",
      link: interview.studentPath,
    });
    email({
      recipient: interview.student,
      subject: `Reminder: pick an interview time for ${interview.offer_title}`,
      heading: "Pick an interview time",
      paragraphs: [message],
      action: { label: "Choose a time", url: appUrl(interview.studentPath) },
    });
  }
  return due.length;
};

/** To students whose saved search finds the offer and who haven't applied. */
const closingOffers = async () => {
  let sent = 0;
  for (const offer of await reminderRepository.listClosingOffers(tunisDay(), tunisDay(CLOSING_DAYS))) {
    // eslint-disable-next-line no-await-in-loop
    const people = await savedSearchRepository.listAlerted({
      title: offer.title,
      content: offer.content,
      type: offer.type,
      companyId: offer.company_id,
    });
    const entries = people
      .filter((person) => !offer.applicants.includes(person.user_id))
      .map((person) => ({ subject: offer.id, recipientId: person.user_id }));
    // eslint-disable-next-line no-await-in-loop
    const due = await reminderRepository.claim("offer-closing", entries);
    const day = new Date(offer.apply_by).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
    for (const { recipientId } of due) {
      // eslint-disable-next-line no-await-in-loop
      await notify({
        recipientType: "student",
        recipientId,
        key: "offerClosing",
        params: { company: offer.company_name, offer: offer.title, day: offer.apply_by }, // shown in the reader's language
        title: `Apply by ${day}`,
        message: `"${offer.title}" at ${offer.company_name} closes soon.`,
        type: "warning",
        link: offerLink(offer.id),
      });
    }
    sent += due.length;
  }
  return sent;
};

const alertEmails = async () => {
  const people = await reminderRepository.listUnreadAlerts(MAX_ALERT_EMAILS);
  const due = await reminderRepository.claim(
    "alert-email",
    people.map((person) => ({ subject: tunisDay(), recipientId: person.id, person }))
  );
  for (let i = 0; i < due.length; i += EMAILS_AT_ONCE) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(
      due.slice(i, i + EMAILS_AT_ONCE).map(({ person }) =>
        email({
          recipient: person,
          subject: person.offers.length === 1 ? `New offer: ${person.offers[0].offer}` : `${person.offers.length} new offers for you`,
          heading: "New offers for your saved searches",
          paragraphs: [`Hello ${person.firstname},`, "These offers were published since yesterday."],
          details: person.offers.slice(0, 10).map(({ company, offer }) => ({ label: company, value: offer })),
          action: { label: "See the offers", url: appUrl("/user/offers") },
        })
      )
    );
  }
  return due.length;
};

/** Runs everything; one failing part doesn't stop the others. Returns how many were sent. */
const runDaily = async () => {
  const jobs = { interviewsSoon, unansweredInterviews, closingOffers, alertEmails, prune: reminderRepository.prune, pruneAudit: adminAuditRepository.prune };
  const result = {};
  for (const [name, job] of Object.entries(jobs)) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const sent = await job();
      if (typeof sent === "number") result[name] = sent;
    } catch (err) {
      console.error(`Daily reminders, ${name}:`, err.message || err);
      result[name] = "failed";
    }
  }
  return result;
};

const FIRST_HOUR = 7;
const CHECK_EVERY_MS = 15 * 60 * 1000;

/** For a normal server: once a day, from 7:00 in Tunis. */
const startTimer = () => {
  let lastDay = null;
  const check = async () => {
    scanAgain().catch((err) => console.error("Document scan failed:", err.message || err));
    if (tunisHour() < FIRST_HOUR || lastDay === tunisDay()) return;
    lastDay = tunisDay();
    console.log("Daily reminders:", JSON.stringify(await runDaily()));
  };
  check();
  const timer = setInterval(check, CHECK_EVERY_MS);
  timer.unref();
  return timer;
};

module.exports = { runDaily, startTimer };
