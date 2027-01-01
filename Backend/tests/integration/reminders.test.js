const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn() }));

const wait = async (check) => {
  for (let i = 0; i < 50; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (await check()) return;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error("Nothing happened in time.");
};

describeWithDb("saved-search alerts and daily reminders", () => {
  let database;
  let app;
  let mail;
  let seed;
  let runDaily;
  let tunisDay;

  const as = (user, method, path, body) => {
    const call = request(app)[method](path).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const inbox = async (user, role = "student") => (await as(user, "get", `/api/${role}/notifications`)).body;
  const keys = async (user, role) => (await inbox(user, role)).map((entry) => entry.extra.key);
  const save = (user, filters, notify = true, name = "My search") => as(user, "post", "/api/search/saved", { name, filters, notify });
  const offerBody = (overrides) => ({
    title: "Embedded C internship",
    type: "PFE",
    start_date: "2027-02-01",
    content: "Work on motor control firmware",
    ...overrides,
  });
  const publish = async (company, overrides) => {
    const before = (await database.db.query("SELECT count(*)::int AS n FROM announcements")).rows[0].n;
    const res = await as(company, "post", "/api/offers", offerBody(overrides));
    expect(res.status).toBe(201);
    await wait(async () => (await database.db.query("SELECT count(*)::int AS n FROM announcements")).rows[0].n > before);
    await new Promise((resolve) => setTimeout(resolve, 60));
  };
  const application = async (student, company, interview) => {
    const offer = await seed.offer(company.id);
    const { rows } = await database.db.query(
      "INSERT INTO offer_candidacies (offer_id, source_key, student_id, status, created_at) VALUES ($1, gen_random_uuid()::text, $2, 'interview', now()) RETURNING id",
      [offer.id, student.id]
    );
    await database.db.query(
      `INSERT INTO candidacy_interviews (candidacy_id, status, mode, location, slots, chosen_slot, created_at)
       VALUES ($1, $2, 'video', 'https://meet.example.com/x', $3, $4, ${interview.created || "now()"})`,
      [rows[0].id, interview.status, JSON.stringify(interview.slots || []), interview.chosen || null]
    );
    return offer;
  };
  const inHours = (hours) => new Date(Date.now() + hours * 3600000).toISOString();

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    mail = require("../../config/nodemailer.config");
    runDaily = require("../../helpers/reminders").runDaily;
    tunisDay = require("../../utils/days").tunisDay;
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(async () => {
    await database.db.query(
      "TRUNCATE announcements, announcement_receipts, notifications, saved_searches, sent_reminders, candidacy_interviews, offer_candidacies, offers CASCADE"
    );
    mail.sendNotice.mockClear();
  });

  it("alerts exactly the students whose search finds the offer, once", async () => {
    const company = await seed.company();
    const other = await seed.company();
    const joined = { created_at: new Date(Date.now() - 86400000), promotion: "2099" };
    const people = {
      word: [{ q: "MOTOR control" }, true],
      type: [{ type: ["PFE", "Job"] }, true],
      company: [{ companyId: company.id }, true],
      everything: [{}, true],
      wrongWord: [{ q: "marketing" }, false],
      wrongType: [{ type: "Job" }, false],
      wrongCompany: [{ companyId: other.id }, false],
      past: [{ dateTo: "2020-01-01" }, false],
    };
    for (const entry of Object.values(people)) {
      // eslint-disable-next-line no-await-in-loop
      entry.push(await seed.student(joined));
      // eslint-disable-next-line no-await-in-loop
      expect((await save(entry[2], entry[0])).status).toBe(201);
    }
    const silent = await seed.student(joined);
    await save(silent, {}, false);

    await publish(company);
    for (const [name, [, alerted, student]] of Object.entries(people)) {
      // The personal alert replaces the announcement everybody else gets.
      // eslint-disable-next-line no-await-in-loop
      expect([name, await keys(student)]).toEqual([name, [alerted ? "searchMatch" : "newOffer"]]);
    }
    expect(await keys(silent)).toEqual(["newOffer"]);
    const [alert] = await inbox(people.word[2]);
    expect(alert.extra.params).toMatchObject({ search: "My search", offer: "Embedded C internship" });
    expect(alert.extra.link).toMatch(/^\/user\/offers\?offer=/);
  });

  it("one odd stored search doesn't stop the alerts of the others", async () => {
    const [odd, fine] = [await seed.student(), await seed.student()];
    await database.db.query(
      `INSERT INTO saved_searches (user_id, user_type, name, filters, notify)
       VALUES ($1, 'student', 'odd', '{"type": 5, "dateFrom": "soon", "companyId": {"a": 1}}', true)`,
      [odd.id]
    );
    await save(fine, {});
    await publish(await seed.company());
    expect(await keys(fine)).toEqual(["searchMatch"]);
  });

  it("refuses searches it can't use, and too many of them", async () => {
    const student = await seed.student();
    expect((await save(student, { type: "Anything" })).status).toBe(400);
    expect((await save(student, { dateFrom: "soon" })).status).toBe(400);
    const saved = (await save(student, {})).body;
    expect((await as(student, "patch", `/api/search/saved/${saved.id}`, { notify: false })).body).toMatchObject({ notify: false, name: "My search" });
    expect((await as(await seed.student(), "patch", `/api/search/saved/${saved.id}`, { notify: true })).status).toBe(404);
    for (let i = 0; i < 19; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await save(student, {});
    }
    expect((await save(student, {})).body.code).toBe("too_many");
  });

  it("closes applications after the last day, in Tunisia", async () => {
    const [company, student] = [await seed.company(), await seed.student()];
    const [open, over] = [await seed.offer(company.id), await seed.offer(company.id)];
    await database.db.query("UPDATE offers SET apply_by = $2 WHERE id = $1", [open.id, tunisDay()]);
    await database.db.query("UPDATE offers SET apply_by = $2 WHERE id = $1", [over.id, tunisDay(-1)]);
    const apply = (offer) => as(student, "post", `/api/student/apply/${offer.id}`, { body: "Hello" });
    expect((await apply(open)).status).toBe(200);
    const late = await apply(over);
    expect([late.status, late.body.code]).toEqual([409, "closed"]);
    const listed = (await as(student, "get", "/api/offers")).body.find((offer) => offer.id === over.id);
    expect(listed.applyBy).toBe(tunisDay(-1));
    const active = (await as(student, "get", "/api/search/offers/advanced?active=true")).body.offers.map((offer) => offer.id);
    expect(active).toEqual([open.id]);
    await seed.company(); // has no offers
    expect((await as(student, "get", "/api/search/companies")).body).toEqual([{ id: company.id, name: company.name }]);
  });

  it("keeps the last day when an offer is edited without it, and refuses a bad one", async () => {
    const company = await seed.company();
    expect((await as(company, "post", "/api/offers", offerBody({ apply_by: "2027-02-40" }))).status).toBe(400);
    await publish(company, { apply_by: "2027-03-01" });
    const [offer] = (await as(company, "get", "/api/offers/myoffers")).body;
    expect(offer.applyBy).toBe("2027-03-01");
    await as(company, "patch", `/api/offers?id=${offer.id}`, offerBody({ title: "A new title" }));
    expect((await as(company, "get", "/api/offers/myoffers")).body[0]).toMatchObject({ title: "A new title", applyBy: "2027-03-01" });
    await as(company, "patch", `/api/offers?id=${offer.id}`, offerBody({ apply_by: "" }));
    expect((await as(company, "get", "/api/offers/myoffers")).body[0].applyBy).toBeNull();
  });

  it("reminds of closing offers once, except those who applied", async () => {
    const [company, waiting, applied] = [await seed.company(), await seed.student(), await seed.student()];
    await save(waiting, { q: "embedded" });
    await save(applied, { q: "embedded" });
    const [soon, later] = [await seed.offer(company.id), await seed.offer(company.id)];
    await database.db.query("UPDATE offers SET apply_by = $2 WHERE id = $1", [soon.id, tunisDay(2)]);
    await database.db.query("UPDATE offers SET apply_by = $2 WHERE id = $1", [later.id, tunisDay(9)]);
    await as(applied, "post", `/api/student/apply/${soon.id}`, { body: "Hello" });
    expect((await runDaily()).closingOffers).toBe(1);
    expect((await runDaily()).closingOffers).toBe(0);
    expect((await inbox(waiting))[0].extra).toMatchObject({ key: "offerClosing", params: { day: tunisDay(2) } });
    expect(await keys(applied)).toEqual(["applied"]);
  });

  it("reminds both sides of an interview, with an email, once per time", async () => {
    const [company, student] = [await seed.company(), await seed.student()];
    await application(student, company, { status: "confirmed", chosen: inHours(20) });
    await application(student, company, { status: "confirmed", chosen: inHours(60) });
    await application(student, company, { status: "cancelled", chosen: inHours(20) });
    expect(await runDaily()).toEqual({ interviewsSoon: 2, unansweredInterviews: 0, closingOffers: 0, alertEmails: 0 });
    expect(mail.sendNotice.mock.calls.map(([notice]) => notice.to).sort()).toEqual([company.email, student.email].sort());
    expect(await keys(student)).toEqual(["interviewSoon"]);
    expect(await keys(company, "company")).toEqual(["interviewSoon"]);
    expect((await runDaily()).interviewsSoon).toBe(0);
    await database.db.query("UPDATE candidacy_interviews SET chosen_slot = $1 WHERE status = 'confirmed'", [inHours(25)]);
    expect((await runDaily()).interviewsSoon).toBe(4); // both were moved
  });

  it("reminds of interview times that wait for an answer, while one is still possible", async () => {
    const company = await seed.company();
    const [late, fresh, missed] = [await seed.student(), await seed.student(), await seed.student()];
    await application(late, company, { status: "proposed", slots: [inHours(90)], created: "now() - interval '2 days'" });
    await application(fresh, company, { status: "proposed", slots: [inHours(90)] });
    await application(missed, company, { status: "proposed", slots: [inHours(-5)], created: "now() - interval '2 days'" });
    expect((await runDaily()).unansweredInterviews).toBe(1);
    expect(await keys(late)).toEqual(["interviewWaiting"]);
  });

  it("emails unread alerts once a day, only to people who want emails", async () => {
    const [student, quiet] = [await seed.student(), await seed.student()];
    await save(student, {});
    await save(quiet, {});
    await as(quiet, "patch", "/api/auth/preferences", { emailNotifications: false });
    const company = await seed.company();
    await publish(company);
    await publish(company, { title: "Second internship" });
    expect((await runDaily()).alertEmails).toBe(1);
    expect((await runDaily()).alertEmails).toBe(0);
    expect(mail.sendNotice).toHaveBeenCalledTimes(1);
    expect(mail.sendNotice.mock.calls[0][0]).toMatchObject({ to: student.email, subject: "2 new offers for you" });
    expect(mail.sendNotice.mock.calls[0][0].details).toHaveLength(2);
  });

  it("only Vercel's cron can start the job", async () => {
    const call = (secret) => request(app).get("/api/cron/daily").set("Authorization", `Bearer ${secret}`);
    delete process.env.CRON_SECRET;
    expect((await call("undefined")).status).toBe(404);
    process.env.CRON_SECRET = "s3cret";
    try {
      expect((await call("wrong")).status).toBe(401);
      expect((await call("s3cret")).body).toMatchObject({ interviewsSoon: 0 });
    } finally {
      delete process.env.CRON_SECRET;
    }
  });
});
