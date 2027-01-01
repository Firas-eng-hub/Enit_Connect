jest.mock("web-push", () => ({ sendNotification: jest.fn(async () => ({})) }));
jest.mock("../../repositories/pushSubscription.repository", () => ({
  listForRecipients: jest.fn(async () => []),
  listPage: jest.fn(async () => []),
  removeEndpoints: jest.fn(async () => {}),
}));
const webpush = require("web-push");
const subscriptions = require("../../repositories/pushSubscription.repository");
const push = require("../../helpers/push");
const { mergePreferences, mutedTopics, readPreferences } = require("../../utils/notification-preferences");
const { currentAcademicYear } = require("../../utils/account-type");

const device = (id, account = {}) => ({
  id, recipient_id: id, endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: "k", auth: "a", extra: {}, type: "Student", ...account,
});
const reached = () => webpush.sendNotification.mock.calls.map(([target]) => target.endpoint.split("/").pop());

describe("push notifications", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(process.env, { VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv", VAPID_SUBJECT: "mailto:a@example.com" });
  });
  afterAll(() => ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"].forEach((name) => delete process.env[name]));

  it.each([
    ["https://fcm.googleapis.com/fcm/send/abc", true],
    ["https://jmt17.google.com/fcm/send/abc", true],
    ["https://www.google.com/x", false],
    ["https://updates.push.services.mozilla.com/wpush/v2/abc", true],
    ["https://web.push.apple.com/abc", true],
    ["https://db5p.notify.windows.com/w/?token=abc", true],
    ["http://fcm.googleapis.com/x", false],
    ["https://fcm.googleapis.com:8443/x", false],
    ["https://fcm.googleapis.com@10.0.0.1/x", false],
    ["https://fcm.googleapis.com.evil.example/x", false],
    ["https://evilnotify.windows.com/x", false],
    ["https://localhost/x", false],
    ["https://169.254.169.254/latest", false],
    ["nonsense", false],
  ])("accepts only real push services: %s", (url, expected) => {
    expect(push.isPushEndpoint(url)).toBe(expected);
  });

  it("does nothing until the keys are set", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    await push.deliver([{ recipient_type: "student", recipient_id: "s1", title: "T", message: "M" }]);
    await push.announce({ audience: "student", topic: "news" });
    expect(push.publicKey()).toBeNull();
    expect(subscriptions.listForRecipients).not.toHaveBeenCalled();
    expect(subscriptions.listPage).not.toHaveBeenCalled();
  });

  it("sends an announcement to people who follow its topic", async () => {
    subscriptions.listPage.mockResolvedValueOnce([
      device("student"),
      device("alum", { type: "Alumni" }),
      device("off", { type: "Alumni", extra: { preferences: { notifications: { pushNotifications: false } } } }),
      device("chose", { extra: { preferences: { notifications: { muted: [] } } } }),
    ]);
    await push.announce({ id: "1", audience: "student", topic: "offer:Job", title: "T", message: "M", extra: { link: "/user/offers" } });
    expect(reached()).toEqual(["alum", "chose"]);
    expect(JSON.parse(webpush.sendNotification.mock.calls[0][1])).toMatchObject({ id: "1", link: "/user/offers" });
  });

  it("reads a large audience page by page", async () => {
    subscriptions.listPage.mockResolvedValueOnce(Array.from({ length: 500 }, (_, i) => device(`d${i}`))).mockResolvedValueOnce([device("last")]);
    await push.announce({ id: "1", audience: "student", topic: "news", title: "T", message: "M" });
    expect(subscriptions.listPage.mock.calls.map(([, after]) => after)).toEqual([null, "d499"]);
    expect(webpush.sendNotification).toHaveBeenCalledTimes(501);
  });

  it("gives each person their own text and forgets devices that are gone", async () => {
    subscriptions.listForRecipients.mockResolvedValueOnce([device("s1"), device("s2")]);
    webpush.sendNotification.mockRejectedValueOnce(Object.assign(new Error("gone"), { statusCode: 410 }));
    await push.deliver(["s1", "s2"].map((id) => ({ id, recipient_type: "student", recipient_id: id, title: `for ${id}`, message: "M", extra: {} })));
    expect(webpush.sendNotification.mock.calls.map(([, body]) => JSON.parse(body).title)).toEqual(["for s1", "for s2"]);
    expect(subscriptions.removeEndpoints).toHaveBeenCalledWith([device("s1").endpoint]);
  });
});

describe("notification preferences", () => {
  it("starts from what suits the account", () => {
    const year = currentAcademicYear();
    expect(mutedTopics("student", { type: "Alumni" })).toEqual(["offer:PFA", "offer:PFE", "offer:Intership"]);
    expect(mutedTopics("student", { type: "Student", promotion: String(year) })).toEqual(["offer:Job"]);
    expect(mutedTopics("student", { type: "Student", promotion: String(year - 2) })).toEqual([]);
    expect(mutedTopics("company", {})).toEqual([]);
  });

  it("stores only explicit choices", () => {
    const extra = mergePreferences({ other: 1 }, { emailNotifications: false });
    expect(extra).toEqual({ other: 1, preferences: { notifications: { emailNotifications: false } } });
    expect(readPreferences("student", { type: "Alumni", extra })).toMatchObject({ emailNotifications: false, pushNotifications: true });
    expect(mutedTopics("student", { type: "Alumni", extra: mergePreferences(extra, { muted: ["news"] }) })).toEqual(["news"]);
  });
});
