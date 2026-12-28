const mockSendMail = jest.fn().mockResolvedValue({});
jest.mock("nodemailer", () => ({ createTransport: () => ({ sendMail: mockSendMail }) }));

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("nodemailer.config templates", () => {
  const env = { ...process.env };
  let mail;

  beforeAll(() => {
    process.env.EMAIL_USER = "sender@example.com";
    process.env.EMAIL_PASS = "secret";
    mail = require("../../config/nodemailer.config");
  });
  beforeEach(() => mockSendMail.mockClear());
  afterAll(() => {
    process.env = env;
  });

  it("renders the confirmation email with subject, html and text", async () => {
    mail.sendConfirmationEmail("<b>Amel</b>", "amel@example.com", "123456");
    await flush();

    const message = mockSendMail.mock.calls[0][0];
    expect(message.to).toBe("amel@example.com");
    expect(message.subject).toContain("Your verification code");
    expect(message.html).toContain("123456");
    expect(message.html).toContain("&lt;b&gt;Amel&lt;/b&gt;");
    expect(message.html).not.toContain("<b>Amel</b>");
    expect(message.text).toContain("123456");
  });

  it("renders a notice, keeps the subject unescaped and passes attachments", async () => {
    const attachments = [{ filename: "event.ics", content: "x" }];
    mail.sendNotice({
      to: "a@example.com",
      subject: "R&D offer",
      paragraphs: ["First & second"],
      details: [{ label: "Role", value: "Dev" }],
      action: { label: "Open", url: "https://example.com/?a=1&b=2" },
      attachments,
    });
    await flush();

    const message = mockSendMail.mock.calls[0][0];
    expect(message.subject).toBe("R&D offer");
    expect(message.html).toContain("First &amp; second");
    expect(message.text).toContain("First & second");
    expect(message.text).toContain("Open: https://example.com/?a=1&b=2");
    expect(message.attachments).toBe(attachments);
  });

  it("sends the search email to every recipient", async () => {
    mail.sendSearchEmail(["a@example.com", "b@example.com"], "New offers", "Hello");
    await flush();

    expect(mockSendMail.mock.calls.map(([m]) => m.to)).toEqual(["a@example.com", "b@example.com"]);
    expect(mockSendMail.mock.calls[0][0].subject).toBe("New offers");
  });
});
