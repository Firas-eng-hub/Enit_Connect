const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

describeWithDb("contact messages", () => {
  let database;
  let app;
  let admin;
  let student;

  const as = (user, method, path, body) => {
    const call = request(app)[method](path).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const list = async (query = "") => (await as(admin, "get", `/api/admin/message${query}`)).body;
  const write = (name) =>
    request(app).post("/api/admin/message").send({ name, email: "visitor@example.com", message: "A question about the platform" });

  beforeAll(async () => {
    database = await startDatabase();
    app = require("../../app");
    student = await buildSeed(database.db).student();
    admin = (await database.db.query("INSERT INTO admins (email, password) VALUES ('boss@example.com', 'x') RETURNING id")).rows[0];
  }, 60000);
  afterAll(() => database?.stop());
  beforeEach(() => database.db.query("TRUNCATE messages"));

  it("arrives unread, can be read, archived, restored and deleted", async () => {
    expect((await write("Ana")).status).toBe(201);
    expect((await write("Sami")).status).toBe(201);
    const [one, two] = await list();
    expect([one.read, two.read]).toEqual([false, false]);
    expect((await as(admin, "patch", "/api/admin/message/bulk", { ids: [one.id], read: true })).status).toBe(200);
    expect((await as(admin, "get", "/api/admin/nbmessage")).body).toEqual({ nb: 1 });
    await as(admin, "patch", "/api/admin/message/bulk", { ids: [one.id, two.id], archived: true });
    expect([(await list()).length, (await list("?includeArchived=true")).length]).toEqual([0, 2]);
    await as(admin, "patch", "/api/admin/message/bulk", { ids: [two.id], archived: false });
    await as(admin, "patch", "/api/admin/message/read-all");
    expect((await list()).map((message) => [message.name, message.read])).toEqual([[two.name, true]]);
    expect((await as(admin, "delete", `/api/admin/message/${two.id}`)).status).toBe(200);
    expect((await as(admin, "delete", `/api/admin/message/${two.id}`)).status).toBe(404);
  });

  it("is for admins only", async () => {
    expect((await request(app).get("/api/admin/message")).status).toBe(403);
    expect((await as(student, "get", "/api/admin/message")).status).toBe(401);
    expect((await as(student, "patch", "/api/admin/message/bulk", { ids: [], read: true })).status).toBe(401);
  });
});
