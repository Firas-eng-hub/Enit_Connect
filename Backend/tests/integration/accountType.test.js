const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
}));

describeWithDb("account type", () => {
  let database;
  let app;
  let seed;

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(() => database?.stop());

  const signup = async (email, extra) => {
    const res = await request(app)
      .post("/api/student/signup")
      .send({ firstname: "Sami", lastname: "Ben", email, password: "Good!Pass1", ...extra });
    expect(res.status).toBe(201);
    return (await database.db.query("SELECT type FROM students WHERE email = $1", [email])).rows[0].type;
  };

  it("comes from the promotion at signup, whatever the client claims", async () => {
    const year = new Date().getFullYear();
    expect(await signup("old@example.com", { promotion: String(year - 6) })).toBe("Alumni");
    expect(await signup("new@example.com", { promotion: String(year), type: "Alumni" })).toBe("Student");
    expect(await signup("none@example.com", {})).toBe("Student");
  });

  it("can be changed by an admin only", async () => {
    const student = await seed.student();
    const admin = (await database.db.query("INSERT INTO admins (email, password) VALUES ('a@example.com','x') RETURNING id")).rows[0];
    const change = (id) =>
      request(app).patch(`/api/admin/student/${student.id}/type`).set("Authorization", bearer(id)).send({ type: "Alumni" });
    expect((await change(student.id)).status).toBe(401);
    expect((await change(admin.id)).status).toBe(200);
    const row = (await database.db.query("SELECT type FROM students WHERE id = $1", [student.id])).rows[0];
    expect(row.type).toBe("Alumni");
  });
});
