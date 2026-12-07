/**
 * Password reset, end to end against a real PostgreSQL.
 *
 * Runs the real app.js, repositories and all migrations; only outbound email is
 * mocked (to capture the link). Skipped unless TEST_DATABASE_URL is set:
 *
 *   docker compose -f docker-compose.test.yml up -d --wait
 *   TEST_DATABASE_URL=postgresql://enit_test:enit_test@127.0.0.1:5433/enit_connect_test \
 *     npm run test:integration
 */
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeWithDb = TEST_DATABASE_URL ? describe : describe.skip;

// The suite drops and recreates the public schema. Refuse anything that is not
// obviously a disposable test database.
if (TEST_DATABASE_URL) {
  const dbName = new URL(TEST_DATABASE_URL).pathname.replace(/^\//, "");
  if (!/test/i.test(dbName)) {
    throw new Error(`Refusing to reset database "${dbName}": its name must contain "test".`);
  }
  process.env.DATABASE_URL = TEST_DATABASE_URL;
}

process.env.FRONTEND_URL = "https://app.enit-connect.test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-key-for-unit-tests-only";

jest.mock("../../config/nodemailer.config", () => ({
  sendConfirmationEmail: jest.fn(),
  sendSearchEmail: jest.fn(),
  sendRawEmail: jest.fn(async () => ({ success: true })),
  sendPasswordResetEmail: jest.fn(async () => ({ success: true })),
}));

// archiver >= 8 is ESM-only, which Jest's CommonJS runtime cannot require.
jest.mock("archiver", () => jest.fn());

const OLD_PASSWORD = "OldPassw0rd!";
const NEW_PASSWORD = "NewPassw0rd!";

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

const waitFor = async (predicate, timeoutMs = 3000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("waitFor: condition not met in time");
};

// The forgot-password handler responds before doing its work; give that work
// time to finish before asserting that it did NOT happen.
const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

// Each test acts from its own client IP (via X-Forwarded-For, which app.js
// trusts from loopback exactly as it does from nginx), so the per-IP rate
// limiters never carry over from one test to the next.
let clientIp = "10.0.0.1";
let ipCounter = 1;
const nextClientIp = () => {
  ipCounter += 1;
  clientIp = `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`;
};

const getCookie = (res, name) => {
  const cookies = res.headers["set-cookie"] || [];
  const found = cookies.find((c) => c.startsWith(`${name}=`));
  return found ? found.split(";")[0].slice(name.length + 1) : null;
};

describeWithDb("password reset (PostgreSQL)", () => {
  let app;
  let db;
  let mailer;
  const users = {};

  const tokenFromLastEmail = () => {
    const { calls } = mailer.sendPasswordResetEmail.mock;
    const { resetUrl } = calls[calls.length - 1][0];
    const match = /\/reset-password#token=([a-f0-9]{64})$/.exec(resetUrl);
    if (!match) throw new Error(`Unexpected reset URL: ${resetUrl}`);
    return match[1];
  };

  // Request a link and return the raw token from the (mocked) email.
  const requestToken = async (email, type) => {
    const before = mailer.sendPasswordResetEmail.mock.calls.length;
    const res = await post("/api/auth/forgot-password").send({ email, type });
    expect(res.status).toBe(200);
    await waitFor(() => mailer.sendPasswordResetEmail.mock.calls.length > before);
    return tokenFromLastEmail();
  };

  const login = (type, email, password) =>
    post(`/api/${type}/login`).send({ email, password });

  let passwordHash;
  let studentCounter = 0;
  const insertRow = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const seedStudent = (email) =>
    insertRow(
      `INSERT INTO students (firstname, lastname, email, password, status, type, created_at)
       VALUES ('Amira', 'Ben Salah', $1, $2, 'Active', 'Student', now()) RETURNING id`,
      [email, passwordHash]
    );
  // A fresh account per test, so the per-email rate limit never carries over.
  const newStudent = async () => {
    studentCounter += 1;
    const email = `student${studentCounter}@example.com`;
    return { email, id: await seedStudent(email) };
  };

  beforeAll(async () => {
    db = require("../../db");
    await db.query("DROP SCHEMA public CASCADE");
    await db.query("CREATE SCHEMA public");
    await require("../../db/migrate").migrate();

    app = require("../../app");
    mailer = require("../../config/nodemailer.config");

    passwordHash = await bcrypt.hash(OLD_PASSWORD, 10);

    // Joi validates TLDs against the IANA list, so test addresses need a real one.
    users.student = { email: "amira@example.com", id: await seedStudent("amira@example.com") };
    users.company = {
      email: "hr@acme.example.com",
      id: await insertRow(
        `INSERT INTO companies (name, email, password, website, address, city, country, phone, created_at)
         VALUES ('Acme', $1, $2, 'https://acme.example.com', '1 Rue', 'Tunis', 'Tunisia', '+21612345678', now())
         RETURNING id`,
        ["hr@acme.example.com", passwordHash]
      ),
    };
    users.admin = {
      email: "admin@enit.example.com",
      id: await insertRow(
        "INSERT INTO admins (email, password, created_at) VALUES ($1, $2, now()) RETURNING id",
        ["admin@enit.example.com", passwordHash]
      ),
    };
  });

  afterAll(async () => {
    if (db) await db.pool.end();
  });

  const post = (path) => request(app).post(path).set("X-Forwarded-For", clientIp);
  const get = (path) => request(app).get(path).set("X-Forwarded-For", clientIp);

  beforeEach(() => {
    nextClientIp();
    mailer.sendPasswordResetEmail.mockClear();
  });

  describe("POST /api/auth/forgot-password", () => {
    it("emails a single-use link and stores only the token's SHA-256", async () => {
      const token = await requestToken(users.student.email, "student");

      const [args] = mailer.sendPasswordResetEmail.mock.calls[0];
      expect(args.email).toBe(users.student.email);
      expect(args.name).toBe("Amira Ben Salah");
      expect(args.resetUrl).toBe(`https://app.enit-connect.test/reset-password#token=${token}`);

      const { rows } = await db.query(
        "SELECT * FROM password_reset_tokens WHERE user_id = $1",
        [users.student.id]
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].user_type).toBe("Student");
      expect(rows[0].token_hash).toBe(sha256(token));
      expect(rows[0].used_at).toBeNull();
      expect(JSON.stringify(rows[0])).not.toContain(token);
      const ttlMs = new Date(rows[0].expires_at).getTime() - Date.now();
      expect(ttlMs).toBeGreaterThan(29 * 60 * 1000);
      expect(ttlMs).toBeLessThanOrEqual(30 * 60 * 1000);
    });

    it("gives an unknown email exactly the same response, and sends nothing", async () => {
      const known = await post("/api/auth/forgot-password")
        .send({ email: users.company.email, type: "company" });
      const unknown = await post("/api/auth/forgot-password")
        .send({ email: "nobody@example.com", type: "company" });

      expect(unknown.status).toBe(known.status);
      expect(unknown.body).toEqual(known.body);

      await settle();
      const sentTo = mailer.sendPasswordResetEmail.mock.calls.map(([a]) => a.email);
      expect(sentTo).toEqual([users.company.email]);
    });

    it("does not match an account of a different type", async () => {
      await post("/api/auth/forgot-password")
        .send({ email: users.student.email, type: "admin" })
        .expect(200);
      await settle();
      expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it.each([
      [{ email: "not-an-email", type: "student" }],
      [{ email: "a@example.com", type: "superuser" }],
      [{ email: "a@example.com" }],
    ])("rejects an invalid body %j with 400", async (body) => {
      const res = await post("/api/auth/forgot-password").send(body);
      expect(res.status).toBe(400);
    });

    it("rate limits repeated requests for the same email", async () => {
      const send = () =>
        post("/api/auth/forgot-password")
          .send({ email: "flood@example.com", type: "student" });
      for (let i = 0; i < 3; i += 1) {
        expect((await send()).status).toBe(200);
      }
      expect((await send()).status).toBe(429);
    });

    it("blocks a cross-origin browser request (CSRF guard)", async () => {
      const res = await post("/api/auth/forgot-password")
        .set("Origin", "https://evil.test")
        .send({ email: users.student.email, type: "student" });
      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/auth/reset-password", () => {
    it("sets the new password, burns the token and ends every existing session", async () => {
      const { student } = users;

      // An existing session: a refresh token row and an access token issued
      // before the reset.
      const loginRes = await login("student", student.email, OLD_PASSWORD);
      expect(loginRes.status).toBe(200);
      const oldRefresh = getCookie(loginRes, "refreshToken");
      expect(oldRefresh).toBeTruthy();
      const oldAccess = jwt.sign(
        { id: student.id, email: student.email, iat: Math.floor(Date.now() / 1000) - 60 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );
      await get("/api/auth/preferences")
        .set("Cookie", [`accessToken=${oldAccess}`, "userType=student"])
        .expect(200);

      const token = await requestToken(student.email, "student");
      const res = await post("/api/auth/reset-password")
        .send({ token, password: NEW_PASSWORD });
      expect(res.status).toBe(200);

      // Password changed.
      expect((await login("student", student.email, OLD_PASSWORD)).status).toBe(401);
      const fresh = await login("student", student.email, NEW_PASSWORD);
      expect(fresh.status).toBe(200);

      // Old access token rejected, by the API and by the frontend's auth check.
      await get("/api/auth/preferences")
        .set("Cookie", [`accessToken=${oldAccess}`, "userType=student"])
        .expect(401);
      const check = await get("/api/auth/check")
        .set("Cookie", [`accessToken=${oldAccess}`, "userType=student"]);
      expect(check.body.authenticated).toBe(false);

      // Old refresh token gone.
      await post("/api/auth/refresh")
        .set("Cookie", [`refreshToken=${oldRefresh}`])
        .expect(401);

      // A session started right after the reset (same second) still works.
      const freshAccess = getCookie(fresh, "accessToken");
      await get("/api/auth/preferences")
        .set("Cookie", [`accessToken=${freshAccess}`, "userType=student"])
        .expect(200);

      // Single use.
      const again = await post("/api/auth/reset-password")
        .send({ token, password: "Another1!pass" });
      expect(again.status).toBe(400);
      expect(again.body.code).toBe("INVALID_RESET_TOKEN");
    });

    it("works for company and admin accounts", async () => {
      for (const type of ["company", "admin"]) {
        const { email } = users[type];
        const token = await requestToken(email, type);
        await post("/api/auth/reset-password")
          .send({ token, password: NEW_PASSWORD })
          .expect(200);
        expect((await login(type, email, NEW_PASSWORD)).status).toBe(200);
      }
    });

    it("invalidates an earlier link when a new one is requested", async () => {
      const { email } = await newStudent();
      const first = await requestToken(email, "student");
      const second = await requestToken(email, "student");
      expect(second).not.toBe(first);

      const stale = await post("/api/auth/reset-password")
        .send({ token: first, password: NEW_PASSWORD });
      expect(stale.status).toBe(400);

      await post("/api/auth/reset-password")
        .send({ token: second, password: NEW_PASSWORD })
        .expect(200);
    });

    it("rejects an expired token", async () => {
      const token = await requestToken((await newStudent()).email, "student");
      await db.query(
        "UPDATE password_reset_tokens SET expires_at = now() - interval '1 second' WHERE token_hash = $1",
        [sha256(token)]
      );
      const res = await post("/api/auth/reset-password")
        .send({ token, password: "Expired1!pass" });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_RESET_TOKEN");
    });

    it("rejects the account's current password without consuming the token", async () => {
      const student = await newStudent();
      const token = await requestToken(student.email, "student");

      const reused = await post("/api/auth/reset-password").send({ token, password: OLD_PASSWORD });
      expect(reused.status).toBe(400);
      // Generic on purpose: must not confirm that the guess IS the current password.
      expect(reused.body.code).toBe("PASSWORD_REJECTED");
      expect(JSON.stringify(reused.body)).not.toMatch(/current|reuse|same/i);

      // The link still works with a different password.
      await post("/api/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(200);
      expect((await login("student", student.email, NEW_PASSWORD)).status).toBe(200);
    });

    it("rejects a weak password without consuming the token", async () => {
      const token = await requestToken((await newStudent()).email, "student");
      await post("/api/auth/reset-password")
        .send({ token, password: "weak" })
        .expect(400);

      const { rows } = await db.query(
        "SELECT used_at FROM password_reset_tokens WHERE token_hash = $1",
        [sha256(token)]
      );
      expect(rows[0].used_at).toBeNull();
    });

    it.each([
      ["an unknown token", "a".repeat(64)],
      ["a malformed token", "not-a-token"],
    ])("rejects %s", async (_label, token) => {
      const res = await post("/api/auth/reset-password")
        .send({ token, password: NEW_PASSWORD });
      expect(res.status).toBe(400);
    });

    it("lets only one of two concurrent redemptions succeed", async () => {
      const token = await requestToken((await newStudent()).email, "student");
      const results = await Promise.all([
        post("/api/auth/reset-password").send({ token, password: "Racer1!aaaa" }),
        post("/api/auth/reset-password").send({ token, password: "Racer2!bbbb" }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    });
  });

  describe("POST /api/auth/change-password", () => {
    const sessionCookies = (res) => [
      `accessToken=${getCookie(res, "accessToken")}`,
      `userType=${getCookie(res, "userType")}`,
    ];
    const change = (cookies, body) => post("/api/auth/change-password").set("Cookie", cookies).send(body);
    const preferences = (cookies) => get("/api/auth/preferences").set("Cookie", cookies);

    it("requires a signed-in session", async () => {
      const res = await post("/api/auth/change-password").send({
        currentPassword: OLD_PASSWORD,
        newPassword: NEW_PASSWORD,
      });
      expect(res.status).toBe(403);
    });

    it("rejects a wrong current password with 400 (never 401) and keeps the session", async () => {
      const { email } = await newStudent();
      const cookies = sessionCookies(await login("student", email, OLD_PASSWORD));

      const res = await change(cookies, { currentPassword: "Wrong1!pass", newPassword: NEW_PASSWORD });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("INVALID_CURRENT_PASSWORD");

      await preferences(cookies).expect(200);
      expect((await login("student", email, OLD_PASSWORD)).status).toBe(200);
    });

    it("rejects setting the password the account already has", async () => {
      const { email } = await newStudent();
      const cookies = sessionCookies(await login("student", email, OLD_PASSWORD));
      const res = await change(cookies, { currentPassword: OLD_PASSWORD, newPassword: OLD_PASSWORD });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("PASSWORD_REUSED");
      expect((await login("student", email, OLD_PASSWORD)).status).toBe(200);
    });

    it("changes the password, keeps this session and ends every other one", async () => {
      const student = await newStudent();

      // Another device: an older access token and its own refresh token.
      const otherDevice = await login("student", student.email, OLD_PASSWORD);
      const otherRefresh = getCookie(otherDevice, "refreshToken");
      const otherAccess = jwt.sign(
        { id: student.id, email: student.email, iat: Math.floor(Date.now() / 1000) - 60 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
      );
      // A reset link requested earlier must stop working too.
      const pendingResetToken = await requestToken(student.email, "student");

      const thisDevice = await login("student", student.email, OLD_PASSWORD);
      const res = await change(sessionCookies(thisDevice), {
        currentPassword: OLD_PASSWORD,
        newPassword: NEW_PASSWORD,
      });
      expect(res.status).toBe(200);

      // This browser was handed a fresh session that works immediately...
      const fresh = sessionCookies(res);
      await preferences(fresh).expect(200);
      await post("/api/auth/refresh")
        .set("Cookie", [`refreshToken=${getCookie(res, "refreshToken")}`])
        .expect(200);

      // ...while the other device is signed out.
      await preferences([`accessToken=${otherAccess}`, "userType=student"]).expect(401);
      await post("/api/auth/refresh").set("Cookie", [`refreshToken=${otherRefresh}`]).expect(401);

      expect((await login("student", student.email, OLD_PASSWORD)).status).toBe(401);
      expect((await login("student", student.email, NEW_PASSWORD)).status).toBe(200);

      const reset = await post("/api/auth/reset-password").send({
        token: pendingResetToken,
        password: "Another1!pass",
      });
      expect(reset.status).toBe(400);
    });

    it("works for company accounts", async () => {
      const email = "recruiter@example.com";
      await insertRow(
        `INSERT INTO companies (name, email, password, website, address, city, country, phone, created_at)
         VALUES ('Beta', $1, $2, 'https://beta.example.com', '2 Rue', 'Sfax', 'Tunisia', '+21612345679', now())
         RETURNING id`,
        [email, passwordHash]
      );
      const cookies = sessionCookies(await login("company", email, OLD_PASSWORD));
      await change(cookies, { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD }).expect(200);
      expect((await login("company", email, NEW_PASSWORD)).status).toBe(200);
    });

    it("rate limits failed attempts per account", async () => {
      const { email } = await newStudent();
      const cookies = sessionCookies(await login("student", email, OLD_PASSWORD));
      const attempt = () => change(cookies, { currentPassword: "Wrong1!pass", newPassword: NEW_PASSWORD });
      for (let i = 0; i < 5; i += 1) {
        expect((await attempt()).status).toBe(400);
      }
      expect((await attempt()).status).toBe(429);
    });
  });
});
