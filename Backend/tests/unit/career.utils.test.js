const { accountTypeForPromotion } = require("../../utils/account-type");
const { buildEvent } = require("../../utils/ics");
const { formatSlot } = require("../../helpers/notices");

jest.mock("../../repositories", () => ({ notificationRepository: {} }));
jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn() }));

describe("accountTypeForPromotion", () => {
  const december = new Date(2026, 11, 21); // academic year 2026-27
  const march = new Date(2026, 2, 10); // academic year 2025-26

  it.each([
    ["2026", december, "Student"],
    ["2024", december, "Student"],
    ["2023", december, "Alumni"],
    ["2023", march, "Student"],
    ["2022", march, "Alumni"],
    ["2028", december, "Student"],
    ["Promo 2010", december, "Alumni"],
    ["", december, "Student"],
    [undefined, december, "Student"],
    ["GI", december, "Student"],
  ])("%s", (promotion, now, expected) => {
    expect(accountTypeForPromotion(promotion, now)).toBe(expected);
  });
});

describe("buildEvent", () => {
  const event = {
    uid: "42",
    start: "2027-01-12T09:00:00.000Z",
    durationMinutes: 45,
    summary: "Interview; Sofrecom, Tunis",
    description: "Bring your CV\nAsk for Leila",
    location: "Rue du Lac",
  };

  it("writes UTC times and escapes text", () => {
    const text = buildEvent(event);
    expect(text).toContain("DTSTART:20270112T090000Z");
    expect(text).toContain("DTEND:20270112T094500Z");
    expect(text).toContain("SUMMARY:Interview\\; Sofrecom\\, Tunis");
    expect(text).toContain("DESCRIPTION:Bring your CV\\nAsk for Leila");
  });

  it("folds long lines without breaking characters", () => {
    const text = buildEvent({ ...event, summary: "é".repeat(120) });
    for (const line of text.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(text.replace(/\r\n /g, "")).toContain("é".repeat(120));
  });

  it("cannot be given extra properties through text", () => {
    const text = buildEvent({ ...event, summary: "x\r\nATTENDEE:mailto:evil@example.com" });
    expect(text).not.toMatch(/^ATTENDEE/m);
  });
});

describe("formatSlot", () => {
  it("gives the time in Tunis", () => {
    expect(formatSlot("2027-01-12T09:00:00.000Z")).toMatch(/^Tuesday,? 12 January 2027 at 10:00 \(Tunis time\)$/);
  });
});
