const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
}));

const PROFILE = {
  headline: "Embedded engineer, happy to read your CV",
  bio: "Ten years in automotive.",
  topics: ["cv", "technical"],
  languages: ["fr", "ar"],
  capacity: 1,
  accepting: true,
  workAt: "Actia Tunisie",
};
const MESSAGE = "Hello, I am looking for a PFE in embedded systems; could you read my CV?";

describeWithDb("alumni mentoring", () => {
  let database;
  let app;
  let mail;
  let seed;
  let alum;
  let student;

  const as = (user, method, path, body) => {
    const call = request(app)[method](`/api/mentoring${path}`).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const ask = (who, mentor = alum) =>
    as(who, "post", "/requests", { mentorId: mentor.id, topic: "cv", message: MESSAGE });

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    mail = require("../../config/nodemailer.config");
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(async () => {
    mail.sendNotice.mockClear();
    alum = await seed.student({ firstname: "Leila", type: "Alumni", promotion: "2014" });
    student = await seed.student();
    await as(alum, "put", "/profile", PROFILE);
  });

  it("is open to alumni only", async () => {
    expect((await as(student, "get", "/profile")).body).toMatchObject({ eligible: false, profile: null });
    expect((await as(student, "put", "/profile", PROFILE)).body.code).toBe("not_alumni");
    expect((await as(alum, "get", "/profile")).body).toMatchObject({ eligible: true, workAt: "Actia Tunisie" });
  });

  it("lists mentors without contact details, by name, employer, topic", async () => {
    const all = (await as(student, "get", "/mentors?q=leila")).body;
    const found = all.mentors.find((mentor) => mentor.id === alum.id);
    expect(found).toMatchObject({ placesLeft: 1, workAt: "Actia Tunisie", mine: null });
    expect(found).not.toHaveProperty("email");
    expect((await as(student, "get", "/mentors?company=actia%20tunisie")).body.total).toBeGreaterThan(0);
    expect((await as(student, "get", "/mentors?topic=startup")).body.total).toBe(0);
    expect((await as(student, "get", "/mentors?topic=nonsense")).status).toBe(400);
    expect((await as(alum, "get", "/mentors")).body.mentors.map((mentor) => mentor.id)).not.toContain(alum.id);
  });

  it("goes from request to conversation to end", async () => {
    const created = await ask(student);
    expect(created.status).toBe(201);
    const { id } = created.body;
    expect((await ask(student)).body.code).toBe("duplicate");
    expect((await as(student, "post", `/requests/${id}/messages`, { body: "hello?" })).status).toBe(409);
    expect((await as(student, "post", `/requests/${id}/respond`, { accept: true })).status).toBe(404);

    const inbox = (await as(alum, "get", "/requests")).body;
    expect(inbox[0]).toMatchObject({ id, role: "mentor", status: "pending", unread: 1 });
    const accepted = await as(alum, "post", `/requests/${id}/respond`, { accept: true, message: "Send it over." });
    expect(accepted.body.status).toBe("active");

    mail.sendNotice.mockClear();
    await as(student, "get", `/requests/${id}`);
    await as(student, "post", `/requests/${id}/messages`, { body: "Here it is -- thanks; really" });
    await as(student, "post", `/requests/${id}/messages`, { body: "And the cover letter" });
    expect(mail.sendNotice).toHaveBeenCalledTimes(1); // one email per unread stretch

    const thread = (await as(alum, "get", `/requests/${id}`)).body;
    expect(thread.messages.map((message) => message.mine)).toEqual([false, true, false, false]);
    expect((await as(alum, "get", "/requests")).body[0].unread).toBe(0);

    const stranger = await seed.student();
    expect((await as(stranger, "get", `/requests/${id}`)).status).toBe(404);
    expect((await as(stranger, "post", `/requests/${id}/close`)).status).toBe(404);

    expect((await as(student, "post", `/requests/${id}/close`)).body.status).toBe("ended");
    expect((await as(alum, "post", `/requests/${id}/messages`, { body: "bye" })).status).toBe(409);
  });

  it("respects the number of places", async () => {
    const second = await seed.student();
    const first = await ask(student);
    const other = await ask(second);
    expect((await as(alum, "post", `/requests/${first.body.id}/respond`, { accept: true })).status).toBe(200);
    expect((await as(alum, "post", `/requests/${other.body.id}/respond`, { accept: true })).body.code).toBe("full");
    expect((await ask(await seed.student())).body.code).toBe("full");
  });

  it("limits open requests and refuses closed profiles", async () => {
    for (let i = 0; i < 3; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const mentor = await seed.student({ type: "Alumni" });
      // eslint-disable-next-line no-await-in-loop
      await as(mentor, "put", "/profile", PROFILE);
      // eslint-disable-next-line no-await-in-loop
      expect((await ask(student, mentor)).status).toBe(201);
    }
    expect((await ask(student)).body.code).toBe("too_many");
    await as(alum, "put", "/profile", { ...PROFILE, accepting: false });
    expect((await ask(await seed.student())).body.code).toBe("unavailable");
  });

  it("stops people whose messaging is locked", async () => {
    await database.db.query(
      "INSERT INTO mail_user_policies (user_id, user_type, sending_locked, updated_at) VALUES ($1,'student',true,now())",
      [student.id]
    );
    expect((await ask(student)).body.code).toBe("locked");
  });

  it("shows on the tracker how many alumni work at the company", async () => {
    const company = await seed.company({ name: "Actia Tunisie" });
    const offer = await seed.offer(company.id);
    await request(app).post(`/api/student/apply/${offer.id}`).set("Authorization", bearer(student.id)).send({ body: "Hi" });
    const list = await request(app).get("/api/applications").set("Authorization", bearer(student.id));
    expect(list.body[0].mentorsAtCompany).toBeGreaterThan(0);
  });
});
