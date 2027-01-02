const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");
const nodemailer = require("../../config/nodemailer.config");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn(), sendRawEmail: jest.fn() }));
jest.mock("../../config/geocoder.config", () => ({ locateInBackground: jest.fn() }));

const STUDENT = { firstname: "Sarra", lastname: "Ben Ali", password: "Right!Pass1", promotion: "2027", address: "12 Secret Street", city: "Tunis", country: "Tunisia" };
const COMPANY = { password: "Right!Pass1", website: "https://acme.example", address: "1 rue", city: "Tunis", country: "Tunisia", phone: "+21671000000" };

describeWithDb("registration", () => {
  let database;
  let app;
  let seed;
  let admin;

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    seed = buildSeed(database.db);
    admin = (await database.db.query("INSERT INTO admins (email, password) VALUES ('admin@example.com', 'x') RETURNING *")).rows[0];
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(() => jest.clearAllMocks());

  const wait = () => new Promise((resolve) => setTimeout(resolve, 80));
  const row = async (table, email) => (await database.db.query(`SELECT * FROM ${table} WHERE email = $1`, [email])).rows[0];
  const post = (url, body) => request(app).post(url).send(body);
  const sentCode = () => nodemailer.sendConfirmationEmail.mock.calls.at(-1)[2];
  const asAdmin = (method, url) => request(app)[method](url).set("Authorization", bearer(admin.id));

  it("answers the same for a new and a known address, and tells the owner", async () => {
    const known = await seed.student();
    const fresh = await post("/api/student/signup", { ...STUDENT, email: "fresh@example.com" });
    const taken = await post("/api/student/signup", { ...STUDENT, email: known.email });
    expect([taken.status, taken.body]).toEqual([fresh.status, fresh.body]);
    expect(nodemailer.sendNotice).toHaveBeenCalledWith(expect.objectContaining({ to: known.email }));
    expect((await row("students", known.email)).firstname).toBe(known.firstname);
  });

  it("never sends a student's address to the geocoder", async () => {
    await post("/api/student/signup", { ...STUDENT, email: "private@example.com" });
    const [, , place] = require("../../config/geocoder.config").locateInBackground.mock.calls.at(-1);
    expect(place).toEqual({ city: "Tunis", country: "Tunisia" });
  });

  it("doesn't repeat the password in a validation error", async () => {
    const res = await post("/api/student/signup", { ...STUDENT, email: "x@example.com", password: "weakpassword" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("weakpassword");
  });

  it("confirms with one message for every failure, after at most 5 guesses", async () => {
    await post("/api/student/signup", { ...STUDENT, email: "guess@example.com" });
    const code = sentCode();
    const wrong = code === "000000" ? "000001" : "000000";
    const unknown = await post("/api/student/confirm", { email: "nobody@example.com", code });
    const bad = await post("/api/student/confirm", { email: "guess@example.com", code: wrong });
    expect([bad.status, bad.body]).toEqual([unknown.status, unknown.body]);

    await database.db.query("UPDATE students SET verification_attempts = 5 WHERE email = 'guess@example.com'");
    expect((await post("/api/student/confirm", { email: "guess@example.com", code })).status).toBe(400);
    await database.db.query("UPDATE students SET verification_attempts = 0 WHERE email = 'guess@example.com'");
    expect((await post("/api/student/confirm", { email: "guess@example.com", code })).status).toBe(200);
    expect((await row("students", "guess@example.com")).status).toBe("Active");
  });

  it("sends a new code at most once a minute, and five times an hour", async () => {
    const email = "again@example.com";
    await post("/api/student/signup", { ...STUDENT, email });
    nodemailer.sendConfirmationEmail.mockClear();
    const resend = async () => {
      const res = await post("/api/student/resend-confirmation", { email });
      await wait();
      return res.status;
    };
    const minuteLater = () =>
      database.db.query("UPDATE students SET verification_expires_at = verification_expires_at - interval '61 seconds' WHERE email = $1", [email]);

    expect(await resend()).toBe(200);
    expect(nodemailer.sendConfirmationEmail).not.toHaveBeenCalled();
    await minuteLater();
    expect(await resend()).toBe(200);
    expect(await resend()).toBe(200);
    expect(nodemailer.sendConfirmationEmail).toHaveBeenCalledTimes(1);
    expect([await resend(), await resend(), await resend()]).toEqual([200, 200, 429]);
  });

  describe("companies", () => {
    const login = (email) => post("/api/company/login", { email, password: COMPANY.password });
    const register = async (name) => {
      const email = `${name.toLowerCase()}@example.com`;
      await post("/api/company/signup", { ...COMPANY, name, email }).expect(201);
      const code = sentCode();
      return { email, code, confirm: () => post("/api/company/confirm", { email, code }) };
    };

    it("wait for an admin after confirming their email", async () => {
      const { email, confirm } = await register("Waiting");
      expect((await login(email)).body.code).toBe("unverified");
      expect((await confirm()).body.waitingForApproval).toBe(true);
      const blocked = await login(email);
      expect([blocked.status, blocked.body.code]).toEqual([403, "waiting_for_approval"]);

      const { id } = await row("companies", email);
      // Neither a token nor the public profile works before the approval.
      expect((await request(app).get("/api/offers/myoffers").set("Authorization", bearer(id))).status).toBe(401);
      expect((await request(app).get(`/api/company/info?id=${id}`).set("Authorization", bearer(admin.id))).status).toBe(404);
      const notices = (await database.db.query("SELECT extra FROM notifications WHERE recipient_id = $1", [admin.id])).rows;
      expect(notices.map((notice) => notice.extra)).toContainEqual(expect.objectContaining({ key: "companyReview", params: { name: "Waiting" } }));

      const waiting = await asAdmin("get", "/api/admin/users?type=waiting");
      expect(waiting.body.data.map((company) => company.id)).toEqual([id]);
      expect((await asAdmin("post", `/api/admin/company/${id}/approve`)).body).toEqual({ id, status: "Active" });
      expect((await asAdmin("post", `/api/admin/company/${id}/approve`)).status).toBe(404);
      expect(nodemailer.sendNotice).toHaveBeenCalledWith(expect.objectContaining({ to: email }));
      expect((await login(email)).status).toBe(200);
    });

    it("can't get around the approval with a password reset, an edit or a new code", async () => {
      const { email } = await register("Sneaky");
      const { id } = await row("companies", email);
      await post("/api/auth/password/forgot", { email, userType: "company" }).expect(202);
      await wait();
      const { code } = nodemailer.sendNotice.mock.calls.at(-1)[0];
      await post("/api/auth/password/reset", { email, userType: "company", code, password: COMPANY.password }).expect(200);
      expect((await row("companies", email)).status).toBe("Review");

      await asAdmin("patch", `/api/admin/company/${id}`).send({ city: "Sfax" }).expect(200);
      await post("/api/company/resend-confirmation", { email }).expect(200);
      await wait();
      expect(await row("companies", email)).toMatchObject({ status: "Review", city: "Sfax" });
    });

    it("that an admin added only confirm their email", async () => {
      await asAdmin("post", "/api/admin/company/add").send({ ...COMPANY, name: "Invited", email: "invited@example.com" }).expect(201);
      const confirmed = await post("/api/company/confirm", { email: "invited@example.com", code: sentCode() });
      expect(confirmed.body.waitingForApproval).toBe(false);
      expect((await login("invited@example.com")).status).toBe(200);
    });
  });

  it("leaves an unconfirmed student unconfirmed when an admin edits the profile", async () => {
    const student = await seed.student({ status: "Pending" });
    await asAdmin("patch", `/api/admin/student/${student.id}`).send({ city: "Sfax" }).expect(200);
    expect(await row("students", student.email)).toMatchObject({ status: "Pending", city: "Sfax" });
  });
});
