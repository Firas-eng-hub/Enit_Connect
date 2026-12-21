const request = require("supertest");
const bcrypt = require("bcrypt");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
}));

const NEW_PASSWORD = "Fresh!Pass9";

describeWithDb("password reset", () => {
  let database;
  let app;
  let mail;
  let seed;
  let issueCode;

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    mail = require("../../config/nodemailer.config");
    issueCode = require("../../controllers/password.controller").issueCode;
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(() => mail.sendNotice.mockClear());

  const reset = (body) => request(app).post("/api/auth/password/reset").send({ password: NEW_PASSWORD, ...body });
  const lastCode = () => mail.sendNotice.mock.calls.at(-1)[0].code;
  const newStudent = async (overrides) => seed.student({ password: await bcrypt.hash("Old!Pass1", 4), ...overrides });

  it("answers the same for known and unknown addresses", async () => {
    const known = await newStudent();
    const answers = await Promise.all(
      [known.email, "nobody@example.com"].map((email) =>
        request(app).post("/api/auth/password/forgot").send({ email, userType: "student" })
      )
    );
    expect(answers.map((answer) => answer.status)).toEqual([202, 202]);
    expect(answers[0].body).toEqual(answers[1].body);
  });

  it("changes the password, ends every session and tells the owner", async () => {
    const student = await newStudent({ status: "Pending" });
    const session = bearer(student.id);
    await database.db.query(
      "INSERT INTO refresh_tokens (token, user_id, user_type, expires_at, created_at) VALUES ('t1',$1,'Student',now() + interval '1 day',now())",
      [student.id]
    );
    await issueCode("student", student.email);
    // The session was opened in an earlier second than the reset.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const res = await reset({ email: student.email, userType: "student", code: lastCode() });
    expect(res.status).toBe(200);
    expect(mail.sendNotice.mock.calls.at(-1)[0].subject).toMatch(/password was changed/);

    const login = await request(app).post("/api/student/login").send({ email: student.email, password: NEW_PASSWORD });
    expect(login.status).toBe(200);
    // Role-guarded routes, and routes open to every account.
    for (const path of ["/api/applications", "/api/mail/folders/inbox", "/api/offers", `/api/student/${student.id}`]) {
      // eslint-disable-next-line no-await-in-loop
      expect([path, (await request(app).get(path).set("Authorization", session)).status]).toEqual([path, 401]);
    }
    const renewed = login.headers["set-cookie"].map((cookie) => cookie.split(";")[0]).join("; ");
    expect((await request(app).get("/api/mail/folders/inbox").set("Cookie", renewed)).status).toBe(200);
    const tokens = await database.db.query("SELECT 1 FROM refresh_tokens WHERE token = 't1'");
    expect(tokens.rows).toHaveLength(0);
    expect((await reset({ email: student.email, userType: "student", code: lastCode() || "000000" })).status).toBe(400);
  });

  it("works for companies and admins", async () => {
    const company = await seed.company();
    await issueCode("company", company.email);
    expect((await reset({ email: company.email, userType: "company", code: lastCode() })).status).toBe(200);

    await database.db.query("INSERT INTO admins (email, password) VALUES ('boss@example.com', 'x')");
    await issueCode("admin", "boss@example.com");
    expect((await reset({ email: "boss@example.com", userType: "admin", code: lastCode() })).status).toBe(200);
  });

  it("stops accepting the right code after five wrong ones", async () => {
    const student = await newStudent();
    await issueCode("student", student.email);
    const code = lastCode();
    const wrong = code === "111111" ? "222222" : "111111";
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      expect((await reset({ email: student.email, userType: "student", code: wrong })).status).toBe(400);
    }
    expect((await reset({ email: student.email, userType: "student", code })).status).toBe(400);
  });

  it("refuses expired codes, replaced codes and weak passwords", async () => {
    const student = await newStudent();
    await issueCode("student", student.email);
    const first = lastCode();
    expect(await issueCode("student", student.email)).toBe(false); // one minute between codes
    await database.db.query("UPDATE password_resets SET created_at = now() - interval '2 minutes' WHERE user_id = $1", [student.id]);
    expect(await issueCode("student", student.email)).toBe(true);
    const second = lastCode();
    if (first !== second) {
      expect((await reset({ email: student.email, userType: "student", code: first })).status).toBe(400);
    }
    expect((await reset({ email: student.email, userType: "student", code: second, password: "weak" })).status).toBe(400);
    await database.db.query("UPDATE password_resets SET expires_at = now() - interval '1 second' WHERE user_id = $1", [student.id]);
    expect((await reset({ email: student.email, userType: "student", code: second })).status).toBe(400);
  });

  it("never stores the code itself", async () => {
    const student = await newStudent();
    await issueCode("student", student.email);
    const { rows } = await database.db.query("SELECT * FROM password_resets WHERE user_id = $1", [student.id]);
    expect(JSON.stringify(rows)).not.toContain(`"${lastCode()}"`);
    expect(rows[0].code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("sends at most ten codes a day", async () => {
    const student = await newStudent();
    await database.db.query(
      `INSERT INTO password_resets (user_type, user_id, code_hash, expires_at, created_at)
       SELECT 'student', $1, 'aa', now(), now() - interval '2 hours' FROM generate_series(1, 10)`,
      [student.id]
    );
    expect(await issueCode("student", student.email)).toBe(false);
  });
});
