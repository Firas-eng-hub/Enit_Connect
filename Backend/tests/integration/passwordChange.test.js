const request = require("supertest");
const bcrypt = require("bcrypt");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn() }));

const OLD = "Old!Pass1";
const NEXT = "Fresh!Pass9";

describeWithDb("password change", () => {
  let database;
  let app;
  let mail;
  let seed;

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    mail = require("../../config/nodemailer.config");
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());

  const change = (session, body) => request(app).post("/api/auth/password/change").set("Authorization", session).send(body);
  const count = async (table, column, id) =>
    (await database.db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`, [id])).rows[0].n;

  it("keeps this session, ends the others and tells the owner", async () => {
    const company = await seed.company({ password: await bcrypt.hash(OLD, 4) });
    const session = bearer(company.id);
    await database.db.query(
      "INSERT INTO refresh_tokens (token, user_id, user_type, expires_at, created_at) VALUES ('other',$1,'Company',now() + interval '1 day',now())",
      [company.id]
    );
    await database.db.query(
      "INSERT INTO push_subscriptions (recipient_type, recipient_id, endpoint, p256dh, auth) VALUES ('company',$1,'https://fcm.googleapis.com/x','k','a')",
      [company.id]
    );
    await new Promise((resolve) => setTimeout(resolve, 1100)); // the session is from an earlier second

    const res = await change(session, { current_password: OLD, password: NEXT });
    expect(res.status).toBe(200);
    expect(mail.sendNotice.mock.calls.at(-1)[0]).toMatchObject({ to: company.email, subject: expect.stringMatching(/was changed/) });

    const cookies = res.headers["set-cookie"].map((cookie) => cookie.split(";")[0]).join("; ");
    expect((await request(app).get("/api/company/notifications").set("Cookie", cookies)).status).toBe(200);
    expect((await request(app).get("/api/company/notifications").set("Authorization", session)).status).toBe(401);
    expect(await count("refresh_tokens", "user_id", company.id)).toBe(1); // only the new one
    expect(await count("push_subscriptions", "recipient_id", company.id)).toBe(0);
    expect((await request(app).post("/api/company/login").send({ email: company.email, password: NEXT })).status).toBe(200);
  });

  it("refuses a wrong current password without ending the session", async () => {
    const student = await seed.student({ password: await bcrypt.hash(OLD, 4) });
    const wrong = await change(bearer(student.id), { current_password: "Nope!Pass1", password: NEXT });
    expect([wrong.status, wrong.body.code]).toEqual([400, "wrong_password"]);
    const same = await change(bearer(student.id), { current_password: OLD, password: OLD });
    expect([same.status, same.body.code]).toEqual([400, "same_password"]);
    expect((await change(bearer(student.id), { current_password: OLD, password: "short" })).status).toBe(400);
    const row = await database.db.query("SELECT password, password_changed_at FROM students WHERE id = $1", [student.id]);
    expect(await bcrypt.compare(OLD, row.rows[0].password)).toBe(true);
    expect(row.rows[0].password_changed_at).toBeNull();
  });

  it("needs a session, and stops guessing", async () => {
    expect((await request(app).post("/api/auth/password/change").send({ current_password: OLD, password: NEXT })).status).toBe(403);
    const student = await seed.student({ password: await bcrypt.hash(OLD, 4) });
    for (let i = 0; i < 10; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await change(bearer(student.id), { current_password: `Guess!Pass${i}`, password: NEXT });
    }
    expect((await change(bearer(student.id), { current_password: OLD, password: NEXT })).status).toBe(429);
  });
});
