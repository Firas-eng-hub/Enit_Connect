const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
  sendRawEmail: jest.fn(async () => ({ success: true })),
  sendSearchEmail: jest.fn(),
}));

const inDays = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

describeWithDb("application tracking", () => {
  let database;
  let app;
  let mail;
  let seed;
  let student;
  let company;
  let offer;

  const as = (user, method, path, body) => {
    const call = request(app)[method](path).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const apply = async (who = student, target = offer) =>
    (await as(who, "post", `/api/student/apply/${target.id}`, { body: "I built two boards; pick me." })).body.applicationId;
  const mine = async (id, who = student) =>
    (await as(who, "get", "/api/applications")).body.find((entry) => entry.id === id);

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    mail = require("../../config/nodemailer.config");
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());

  beforeEach(async () => {
    mail.sendNotice.mockClear();
    student = await seed.student();
    company = await seed.company();
    offer = await seed.offer(company.id);
  });

  it("stores an application once and starts its history", async () => {
    const first = await as(student, "post", `/api/student/apply/${offer.id}`, { body: "Hello" });
    expect(first.status).toBe(200);
    const again = await as(student, "post", `/api/student/apply/${offer.id}`, { body: "Hello again" });
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ code: "duplicate", applicationId: first.body.applicationId });

    const entry = await mine(first.body.applicationId);
    expect(entry).toMatchObject({ status: "pending", offer: { title: offer.title }, company: { name: company.name } });
    expect(entry.events.map((event) => event.type)).toEqual(["applied"]);
  });

  it("keeps only one application when the button is pressed twice at once", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => as(student, "post", `/api/student/apply/${offer.id}`, { body: "Hi" }))
    );
    expect(results.map((result) => result.status).sort()).toEqual([200, 409, 409, 409, 409]);
  });

  it("rejects an empty application", async () => {
    const res = await as(student, "post", `/api/student/apply/${offer.id}`, { body: "   " });
    expect(res.status).toBe(400);
  });

  it("shows the student that the company opened the application, once", async () => {
    const id = await apply();
    expect((await as(company, "post", `/api/applications/${id}/viewed`)).body.status).toBe("reviewing");
    await as(company, "post", `/api/applications/${id}/viewed`);
    expect((await mine(id)).events.map((event) => event.type)).toEqual(["applied", "viewed"]);
  });

  it("moves through the stages, passes the message on and emails the outcome", async () => {
    const id = await apply();
    const res = await as(company, "patch", `/api/applications/${id}/status`, {
      status: "shortlisted",
      message: "We liked your boards; more soon -- Leila",
    });
    expect(res.status).toBe(200);
    const entry = await mine(id);
    expect(entry.status).toBe("shortlisted");
    expect(entry.events.at(-1)).toMatchObject({ status: "shortlisted", message: "We liked your boards; more soon -- Leila" });
    expect(mail.sendNotice).toHaveBeenCalledWith(
      expect.objectContaining({ to: student.email, quote: "We liked your boards; more soon -- Leila" })
    );
    const same = await as(company, "patch", `/api/applications/${id}/status`, { status: "shortlisted" });
    expect(same.status).toBe(409);
    expect(same.body.code).toBe("unchanged");
  });

  it("does not email people who turned emails off", async () => {
    await database.db.query("UPDATE students SET extra = $1 WHERE id = $2", [
      JSON.stringify({ preferences: { notifications: { emailNotifications: false } } }),
      student.id,
    ]);
    const id = await apply();
    await as(company, "patch", `/api/applications/${id}/status`, { status: "accepted" });
    expect(mail.sendNotice).not.toHaveBeenCalled();
  });

  it("refuses a status the company may not set", async () => {
    const id = await apply();
    for (const status of ["withdrawn", "pending", "hired"]) {
      expect((await as(company, "patch", `/api/applications/${id}/status`, { status })).status).toBe(400);
    }
  });

  it("runs an interview from proposal to calendar file", async () => {
    const id = await apply();
    const slots = [inDays(3), inDays(4)];
    const proposed = await as(company, "post", `/api/applications/${id}/interviews`, {
      mode: "video",
      location: "https://meet.example.com/abc",
      durationMinutes: 30,
      slots,
    });
    expect(proposed.status).toBe(200);
    const interview = proposed.body.interviews[0];
    expect(proposed.body.status).toBe("interview");

    const wrong = await as(student, "post", `/api/applications/interviews/${interview.id}/respond`, { slot: inDays(9) });
    expect(wrong.body.code).toBe("unknown_slot");

    expect((await as(student, "get", `/api/applications/interviews/${interview.id}/calendar.ics`)).status).toBe(404);
    const confirmed = await as(student, "post", `/api/applications/interviews/${interview.id}/respond`, { slot: slots[1] });
    expect(confirmed.body.interviews[0]).toMatchObject({ status: "confirmed", chosenSlot: slots[1] });
    const recipients = mail.sendNotice.mock.calls.map(([notice]) => notice.to);
    expect(recipients).toEqual(expect.arrayContaining([student.email, company.email]));

    const calendar = await as(student, "get", `/api/applications/interviews/${interview.id}/calendar.ics`);
    expect(calendar.status).toBe(200);
    expect(calendar.text).toContain("BEGIN:VEVENT");
    expect(calendar.text).toContain(`DTSTART:${slots[1].replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`);
    const stranger = await seed.student();
    expect((await as(stranger, "get", `/api/applications/interviews/${interview.id}/calendar.ics`)).status).toBe(404);

    const twice = await as(student, "post", `/api/applications/interviews/${interview.id}/respond`, { slot: slots[0] });
    expect(twice.status).toBe(409);
  });

  it("lets the student ask for other times and the company offer new ones", async () => {
    const id = await apply();
    const first = await as(company, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(2)] });
    const interviewId = first.body.interviews[0].id;
    expect((await as(student, "post", `/api/applications/interviews/${interviewId}/respond`, {})).status).toBe(400);
    const declined = await as(student, "post", `/api/applications/interviews/${interviewId}/respond`, {
      message: "I have an exam that day. Any morning next week works.",
    });
    expect(declined.body.interviews[0].status).toBe("declined");

    const second = await as(company, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(8)] });
    expect(second.body.interviews.map((entry) => entry.status)).toEqual(["declined", "proposed"]);
    const third = await as(company, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(9)] });
    expect(third.body.interviews.map((entry) => entry.status)).toEqual(["declined", "cancelled", "proposed"]);
  });

  it("validates interview proposals", async () => {
    const id = await apply();
    const url = `/api/applications/${id}/interviews`;
    expect((await as(company, "post", url, { mode: "phone", slots: [inDays(-1)] })).status).toBe(400);
    expect((await as(company, "post", url, { mode: "phone", slots: [] })).status).toBe(400);
    expect((await as(company, "post", url, { mode: "onsite", slots: [inDays(1)] })).status).toBe(400);
    expect((await as(company, "post", url, { mode: "video", location: "javascript:alert(1)", slots: [inDays(1)] })).status).toBe(400);
  });

  it("closes the open interview when the application is rejected", async () => {
    const id = await apply();
    await as(company, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(2)] });
    const res = await as(company, "patch", `/api/applications/${id}/status`, { status: "rejected" });
    expect(res.body.interviews[0].status).toBe("cancelled");
    expect((await as(company, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(2)] })).status).toBe(409);
    expect((await as(student, "post", `/api/applications/${id}/withdraw`, {})).status).toBe(409);
  });

  it("lets a student withdraw and apply again", async () => {
    const id = await apply();
    const res = await as(student, "post", `/api/applications/${id}/withdraw`, { message: "I found a PFE." });
    expect(res.body.status).toBe("withdrawn");
    expect((await as(company, "patch", `/api/applications/${id}/status`, { status: "accepted" })).body.code).toBe("withdrawn");
    expect(await apply()).not.toBe(id);
  });

  it("keeps other companies and other students out", async () => {
    const id = await apply();
    const otherCompany = await seed.company();
    const otherStudent = await seed.student();
    expect((await as(otherCompany, "get", `/api/applications/offer/${offer.id}`)).status).toBe(404);
    expect((await as(otherCompany, "post", `/api/applications/${id}/viewed`)).status).toBe(404);
    expect((await as(otherCompany, "patch", `/api/applications/${id}/status`, { status: "rejected" })).status).toBe(404);
    expect((await as(otherCompany, "post", `/api/applications/${id}/interviews`, { mode: "phone", slots: [inDays(1)] })).status).toBe(404);
    expect((await as(otherStudent, "post", `/api/applications/${id}/withdraw`, {})).status).toBe(404);
    expect((await as(otherStudent, "get", "/api/applications")).body).toEqual([]);
    expect((await as(student, "get", `/api/applications/offer/${offer.id}`)).status).toBe(401);
    expect((await mine(id)).status).toBe("pending");
  });

  it("gives the company the applicants of its offer", async () => {
    await apply();
    const res = await as(company, "get", `/api/applications/offer/${offer.id}`);
    expect(res.body.offer.title).toBe(offer.title);
    expect(res.body.applications).toHaveLength(1);
    expect(res.body.applications[0].applicant).toMatchObject({ email: student.email, deleted: false });
  });

  it("tells applicants when their offer is deleted", async () => {
    await apply();
    expect((await as(company, "delete", `/api/offers/${offer.id}`)).status).toBe(200);
    const notifications = (await as(student, "get", "/api/student/notifications")).body;
    expect(notifications.map((entry) => entry.extra.key)).toContain("offerRemoved");
  });
});
