const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn() }));
jest.mock("web-push", () => ({ sendNotification: jest.fn(async () => ({})) }));

const SUBSCRIPTION = {
  endpoint: "https://fcm.googleapis.com/fcm/send/device-1",
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
};

describeWithDb("notifications", () => {
  let database;
  let app;
  let seed;
  let repos;
  let broadcast;
  let webpush;

  const as = (user, method, path, body) => {
    const call = request(app)[method](path).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const list = async (user, role = "student") => (await as(user, "get", `/api/${role}/notifications`)).body;
  const unread = async (user) => (await as(user, "get", "/api/student/notifications/unread-count")).body.count;
  const announce = (topic, title, audiences = ["student"]) =>
    broadcast(audiences, { topic, title, message: title, extra: { key: "news", params: { title } }, links: { student: "/user/home" } }, "Test");
  const joined = { created_at: new Date(Date.now() - 86400000) };

  beforeAll(async () => {
    Object.assign(process.env, { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:a@example.com" });
    database = await startDatabase();
    app = require("../../app");
    repos = require("../../repositories");
    broadcast = require("../../helpers/broadcast-notify").broadcastInBackground;
    webpush = require("web-push");
    seed = buildSeed(database.db);
  }, 60000);
  afterAll(async () => {
    await database?.stop();
    ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].forEach((name) => delete process.env[name]);
  });
  beforeEach(async () => {
    await database.db.query("TRUNCATE announcements, announcement_receipts, notifications, push_subscriptions");
    webpush.sendNotification.mockClear();
  });

  it("stores an announcement once, with its own read state for each person", async () => {
    const [ana, sami] = [await seed.student(joined), await seed.student(joined)];
    await announce("news", "Forum");
    expect((await database.db.query("SELECT count(*)::int AS n FROM announcements")).rows[0].n).toBe(1);
    const [item] = await list(ana);
    expect(item).toMatchObject({ title: "Forum", read: false, extra: { key: "news", link: "/user/home" } });
    expect((await as(ana, "patch", `/api/student/notifications/${item.id}/read`)).status).toBe(200);
    expect([await unread(ana), await unread(sami)]).toEqual([0, 1]);
    expect((await as(ana, "delete", `/api/student/notifications/${item.id}`)).status).toBe(200);
    expect([(await list(ana)).length, (await list(sami)).length]).toEqual([0, 1]);
  });

  it("keeps old announcements from new accounts, and other audiences apart", async () => {
    await announce("news", "Before");
    await announce("news", "For companies", ["company"]);
    const late = await seed.student({ created_at: new Date() });
    expect(await list(late)).toEqual([]);
    const [item] = await list(await seed.company(), "company");
    expect(item.title).toBe("For companies");
    expect((await as(late, "patch", `/api/student/notifications/${item.id}/read`)).status).toBe(404);
  });

  it("shows each person the offers that suit them, until they choose", async () => {
    const student = await seed.student({ ...joined, promotion: "2099" });
    const alum = await seed.student({ ...joined, type: "Alumni" });
    await announce("offer:PFE", "Project");
    await announce("offer:Job", "Job");
    expect((await list(student)).map((entry) => entry.title)).toEqual(["Project"]);
    expect((await list(alum)).map((entry) => entry.title)).toEqual(["Job"]);
    const saved = await as(alum, "patch", "/api/auth/preferences", { muted: ["offer:Job"] });
    expect(saved.body.notifications.muted).toEqual(["offer:Job"]);
    expect((await list(alum)).map((entry) => entry.title)).toEqual(["Project"]);
    expect((await as(alum, "patch", "/api/auth/preferences", { muted: ["everything"] })).status).toBe(400);
  });

  it("does not let announcements or newer read notices push out an unread personal one", async () => {
    const student = await seed.student(joined);
    const item = (title) => ({ recipientType: "student", recipientId: student.id, title, message: "M" });
    await repos.notificationRepository.createNotification(item("Interview"));
    for (let i = 0; i < 40; i += 1) await announce("news", `News ${i}`);
    for (let batch = 0; batch < 3; batch += 1) {
      await repos.notificationRepository.createMany(Array.from({ length: 50 }, (_, i) => item(`Old ${batch}-${i}`)));
      await database.db.query("UPDATE notifications SET read = true WHERE title LIKE 'Old%'");
    }
    const all = await list(student);
    expect(all.find((entry) => entry.title === "Interview")).toMatchObject({ read: false });
    expect(all.length).toBeLessThanOrEqual(130);
  });

  it("marks or clears everything at once", async () => {
    const student = await seed.student(joined);
    await announce("news", "Forum");
    await repos.notificationRepository.createNotification({ recipientType: "student", recipientId: student.id, title: "T", message: "M" });
    expect(await unread(student)).toBe(2);
    await as(student, "patch", "/api/student/notifications/read-all");
    expect(await unread(student)).toBe(0);
    expect(await list(student)).toHaveLength(2);
    await as(student, "delete", "/api/student/notifications");
    expect(await list(student)).toEqual([]);
  });

  it("subscribes a device, sends to it, and moves it to the next person who signs in there", async () => {
    const [ana, sami] = [await seed.student(joined), await seed.student(joined)];
    const path = "/api/student/notifications/push";
    expect((await as(ana, "get", path)).body).toEqual({ key: "pub" });
    expect((await as(ana, "post", path, { ...SUBSCRIPTION, endpoint: "https://internal.example/x" })).status).toBe(400);
    expect((await as(ana, "post", path, SUBSCRIPTION)).status).toBe(201);
    await announce("news", "Forum");
    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);

    expect((await as(sami, "post", path, SUBSCRIPTION)).status).toBe(201);
    await as(ana, "delete", path, { endpoint: SUBSCRIPTION.endpoint }); // no longer Ana's to remove
    const push = require("../../helpers/push");
    const row = (who) => ({ recipient_type: "student", recipient_id: who.id, title: "T", message: "M", extra: {} });
    webpush.sendNotification.mockClear();
    await push.deliver([row(ana)]);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
    await push.deliver([row(sami)]);
    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);
    await as(sami, "delete", path, { endpoint: SUBSCRIPTION.endpoint });
    expect((await database.db.query("SELECT 1 FROM push_subscriptions")).rowCount).toBe(0);
  });

  it("counts the request limit per signed-in account", async () => {
    const [ana, sami] = [await seed.student(joined), await seed.student(joined)];
    const left = async (user) => Number((await as(user, "get", "/api/student/notifications/unread-count")).headers["ratelimit-remaining"]);
    const first = await left(ana);
    expect(await left(ana)).toBe(first - 1);
    expect(await left(sami)).toBe(first);
  });
});
