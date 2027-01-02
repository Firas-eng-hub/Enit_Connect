const bcrypt = require("bcrypt");
const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");
const nodemailer = require("../../config/nodemailer.config");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn(), sendRawEmail: jest.fn() }));
jest.mock("../../config/geocoder.config", () => ({ locateInBackground: jest.fn() }));

const PASSWORD = "Right!Pass1";

describeWithDb("sessions", () => {
  let database;
  let app;
  let student;
  let admin;

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    const hash = await bcrypt.hash(PASSWORD, 4);
    student = await buildSeed(database.db).student({ password: hash });
    admin = (await database.db.query("INSERT INTO admins (email, password) VALUES ('admin@example.com', $1) RETURNING *", [hash])).rows[0];
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(() => jest.clearAllMocks());

  const cookiesOf = (res) => (res.headers["set-cookie"] || []).map((cookie) => cookie.split(";")[0]).filter((c) => !c.endsWith("="));
  const valueOf = (cookies, name) => cookies.find((c) => c.startsWith(`${name}=`))?.split("=")[1];
  const signIn = async () =>
    cookiesOf(await request(app).post("/api/student/login").send({ email: student.email, password: PASSWORD }).expect(200));
  const profile = (cookies) => request(app).get("/api/student/resources").set("Cookie", cookies);
  const post = (url, cookies) => request(app).post(url).set("Cookie", cookies);

  it("ends the session on the server when signing out, but not the other ones", async () => {
    const [here, elsewhere] = [await signIn(), await signIn()];
    expect((await profile(here)).status).toBe(200);
    expect((await post("/api/auth/logout", here)).status).toBe(200);

    expect((await profile(here)).status).toBe(401);
    expect((await request(app).get("/api/auth/check").set("Cookie", here)).body).toEqual({ authenticated: false });
    expect((await post("/api/auth/refresh", here)).status).toBe(401);
    expect((await profile(elsewhere)).status).toBe(200);
  });

  it("ends tokens from before and after a refresh", async () => {
    const first = await signIn();
    const second = cookiesOf(await post("/api/auth/refresh", first).expect(200));
    expect((await profile(second)).status).toBe(200);
    await post("/api/auth/logout", second);
    expect((await profile(first)).status).toBe(401);
    expect((await profile(second)).status).toBe(401);
    expect((await post("/api/auth/refresh", first)).status).toBe(401);
  });

  it("ends tokens that were issued before sessions had an id", async () => {
    const old = [`accessToken=${bearer(student.id).slice(7)}`];
    expect((await profile(old)).status).toBe(200);
    await post("/api/auth/logout", old);
    expect((await profile(old)).status).toBe(401);
  });

  it("ends every session when a replaced refresh token comes back", async () => {
    const stolen = await signIn();
    const current = cookiesOf(await post("/api/auth/refresh", stolen).expect(200));
    await database.db.query(
      `UPDATE refresh_tokens SET extra = extra || jsonb_build_object('rotated_at', now() - interval '5 minutes')
        WHERE user_id = $1 AND extra ? 'rotated_at'`,
      [student.id]
    );
    expect((await post("/api/auth/refresh", stolen)).status).toBe(401);
    expect((await profile(current)).status).toBe(401);
    expect((await post("/api/auth/refresh", current)).status).toBe(401);
  });

  it("stores refresh tokens as hashes", async () => {
    const token = valueOf(await signIn(), "refreshToken");
    const rows = (await database.db.query("SELECT token FROM refresh_tokens")).rows.map((row) => row.token);
    expect(rows).not.toContain(token);
    expect(rows).toContain(require("crypto").createHash("sha256").update(token).digest("hex"));
  });

  describe("admin sign-in", () => {
    const login = (password = PASSWORD) => request(app).post("/api/admin/login").send({ email: admin.email, password });
    const verify = (challenge, code) => request(app).post("/api/admin/login/verify").send({ challenge, code });
    const sentCode = () => nodemailer.sendNotice.mock.calls.at(-1)[0].code;
    const wrong = (code) => String((Number(code) + 1) % 1000000).padStart(6, "0");

    beforeEach(() => {
      process.env.EMAIL_USER = "mail@example.com";
      process.env.EMAIL_PASS = "secret";
    });
    afterEach(() => {
      delete process.env.EMAIL_USER;
      delete process.env.EMAIL_PASS;
      delete process.env.ADMIN_LOGIN_CODE;
    });

    it("needs the emailed code after the password", async () => {
      const first = await login();
      expect(first.status).toBe(202);
      expect(first.body).toEqual({ codeRequired: true, challenge: expect.any(String) });
      expect(cookiesOf(first)).toEqual([]);

      const code = sentCode();
      expect((await verify(first.body.challenge, wrong(code))).body.code).toBe("invalid_code");
      const done = await verify(first.body.challenge, code);
      expect(done.status).toBe(200);
      expect((await request(app).get("/api/admin/users").set("Cookie", cookiesOf(done))).status).toBe(200);
      expect((await verify(first.body.challenge, code)).status).toBe(400);
    });

    it("allows 5 guesses per code, and only the newest code", async () => {
      const older = (await login()).body.challenge;
      const olderCode = sentCode();
      const { challenge } = (await login()).body;
      const code = sentCode();
      expect((await verify(older, olderCode)).status).toBe(400);
      for (let i = 0; i < 5; i += 1) await verify(challenge, wrong(code));
      expect((await verify(challenge, code)).status).toBe(400);
    });

    it("sends no code for a wrong password, and can be switched off", async () => {
      expect((await login("Wrong!Pass1")).status).toBe(401);
      expect(nodemailer.sendNotice).not.toHaveBeenCalled();
      process.env.ADMIN_LOGIN_CODE = "off";
      expect((await login()).status).toBe(200);
    });
  });

  it("logs what admins change, without the values", async () => {
    const as = (method, url) => request(app)[method](url).set("Authorization", bearer(admin.id));
    await as("get", "/api/admin/users");
    await as("patch", `/api/admin/student/${student.id}`).send({ city: "Sfax" }).expect(200);
    await as("patch", `/api/admin/student/${student.id}`).send({ city: 5 }).expect(400);
    await new Promise((resolve) => setTimeout(resolve, 100));
    const logs = (await database.db.query("SELECT * FROM admin_audit_logs WHERE action <> 'sign in'")).rows;
    expect(logs).toMatchObject([
      { admin_id: admin.id, action: "PATCH /api/admin/student/:id", details: { params: { id: student.id }, fields: ["city"] } },
    ]);
    expect(JSON.stringify(logs)).not.toContain("Sfax");
  });
});
