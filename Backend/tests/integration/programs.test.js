const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
}));

const EDITOR = "programs.editor@example.com";
const PDF = Buffer.from("%PDF-1.4 test");
const doc = (...content) => JSON.stringify({ type: "doc", content });
const words = (...texts) => ({
  type: "paragraph",
  content: texts.map((text, i) => ({ type: "text", text, ...(i % 2 && { marks: [{ type: "bold" }] }) })),
});

describeWithDb("programs abroad", () => {
  let database;
  let app;
  let seed;
  let editor;
  let student;
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), "enit-programs-"));

  const as = (user, method, url, body) => {
    const call = request(app)[method](`/api/programs${url}`).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const upload = (user = editor) =>
    as(user, "post", "/manage/files").attach("file", PDF, { filename: "guide.pdf", contentType: "application/pdf" });
  const newPage = async (title = "Your papers") => {
    const program = (await as(editor, "post", "/manage/programs", { name: "Test program" })).body;
    const page = (await as(editor, "post", `/manage/programs/${program.id}/pages`, { title })).body;
    return { program, page };
  };
  const save = (page, content, extra = {}) =>
    as(editor, "put", `/manage/pages/${page.id}`, { title: page.title, content, ...extra });

  beforeAll(async () => {
    process.env.UPLOADS_DIR = uploads;
    process.env.PROGRAM_EDITOR_EMAIL = ` ${EDITOR.toUpperCase()} `;
    database = await startDatabase();
    app = require("../../app");
    seed = buildSeed(database.db);
    editor = await seed.student({ email: EDITOR });
    student = await seed.student();
  }, 60000);
  afterAll(async () => {
    delete process.env.UPLOADS_DIR;
    delete process.env.PROGRAM_EDITOR_EMAIL;
    fs.rmSync(uploads, { recursive: true, force: true });
    await database?.stop();
  });

  it("starts with the three programs, hidden from students until something is published", async () => {
    const drafts = (await as(editor, "get", "/manage")).body;
    expect(drafts.map((program) => program.name)).toEqual([
      "Mitacs Globalink",
      "DAAD",
      "Stipendium Hungaricum (Hungary)",
    ]);
    expect((await as(student, "get", "/")).body).toEqual([]);
  });

  it("refuses every editing route to anyone else", async () => {
    const { program, page } = await newPage();
    const company = await seed.company();
    const pending = await seed.student({ email: "second@example.com", status: "Pending" });
    const routes = [
      ["get", "/manage"],
      ["post", "/manage/programs", { name: "Mine" }],
      ["put", "/manage/programs/order", { ids: [program.id] }],
      ["patch", `/manage/programs/${program.id}`, { name: "Mine" }],
      ["delete", `/manage/programs/${program.id}`],
      ["post", `/manage/programs/${program.id}/pages`, { title: "Mine" }],
      ["put", `/manage/programs/${program.id}/pages/order`, { ids: [page.id] }],
      ["get", `/manage/pages/${page.id}`],
      ["put", `/manage/pages/${page.id}`, { title: "Mine", content: doc(), publish: true }],
      ["post", `/manage/pages/${page.id}/unpublish`],
      ["delete", `/manage/pages/${page.id}`],
    ];
    // One route at a time: all of them at once would wait on the connection pool until it times out.
    for (const [method, url, body] of routes) {
      const [other, unverified, fromCompany, anonymous] = await Promise.all([
        as(student, method, url, body),
        as(pending, method, url, body),
        as(company, method, url, body),
        request(app)[method](`/api/programs${url}`).send(body),
      ]);
      const label = `${method} ${url}`;
      expect([label, other.status, other.body.code]).toEqual([label, 403, "not_editor"]);
      expect([label, unverified.status, unverified.body.code]).toEqual([label, 403, "not_editor"]);
      expect([label, fromCompany.status, anonymous.status]).toEqual([label, 401, 403]);
    }
    expect((await upload(student)).status).toBe(403);
    expect(fs.readdirSync(uploads)).toEqual([]);
    expect((await as(editor, "get", `/manage/pages/${page.id}`)).body.title).toBe("Your papers");
  }, 30000);

  it("ignores the address in the token and needs a verified account", async () => {
    const jwt = require("jsonwebtoken");
    const config = require("../../config/auth.config");
    const forged = jwt.sign({ id: student.id, email: EDITOR }, config.secret);
    const answer = await request(app).get("/api/programs/manage").set("Authorization", `Bearer ${forged}`);
    expect(answer.status).toBe(403);

    await database.db.query("UPDATE students SET status = 'Pending' WHERE id = $1", [editor.id]);
    expect((await as(editor, "get", "/manage")).status).toBe(403);
    await database.db.query("UPDATE students SET status = 'Active' WHERE id = $1", [editor.id]);
  });

  it("lets nobody edit when no editor is configured", async () => {
    const { PROGRAM_EDITOR_EMAIL } = process.env;
    process.env.PROGRAM_EDITOR_EMAIL = "";
    expect((await as(editor, "get", "/manage")).status).toBe(403);
    process.env.PROGRAM_EDITOR_EMAIL = PROGRAM_EDITOR_EMAIL;
  });

  it("tells the interface who the editor is", async () => {
    const check = (user) =>
      request(app)
        .get("/api/auth/check")
        .set("Cookie", [`accessToken=${bearer(user.id).slice(7)}`, "userType=student"]);
    expect((await check(editor)).body.user.canEditPrograms).toBe(true);
    expect((await check(student)).body.user.canEditPrograms).toBe(false);
  });

  it("keeps drafts private, then publishes, then keeps later changes private", async () => {
    const { program, page } = await newPage();
    const read = () => as(student, "get", `/pages/${page.id}`);

    const first = await save(page, doc(words("Get your ", "passport", " first")));
    expect(first.body.status).toBe("draft");
    expect((await read()).status).toBe(404);

    expect((await save(page, doc(words("Get your ", "passport", " first")), { publish: true })).body.status).toBe("published");
    const seen = (await read()).body;
    // The spaces around the bold word survive the request trimmer.
    expect(seen.content.content[0].content.map((part) => part.text)).toEqual(["Get your ", "passport", " first"]);
    const listed = (await as(student, "get", "/")).body.find((entry) => entry.id === program.id);
    expect(listed.pages).toEqual([{ id: page.id, title: "Your papers", publishedAt: expect.any(String) }]);

    const later = await as(editor, "put", `/manage/pages/${page.id}`, { title: "New title", content: doc(words("Secret")) });
    expect(later.body.status).toBe("changed");
    expect((await read()).body).toEqual(seen);

    expect((await as(editor, "post", `/manage/pages/${page.id}/unpublish`)).body).toMatchObject({ status: "draft", title: "New title" });
    expect((await read()).status).toBe(404);
  });

  it("refuses unsupported content and unsafe values", async () => {
    const { program, page } = await newPage();
    expect((await save(page, doc({ type: "script" }))).body.code).toBe("bad_content");
    expect((await save(page, "not json")).status).toBe(400);
    expect((await save({ ...page, title: " " }, doc())).status).toBe(400);
    const patch = (body) => as(editor, "patch", `/manage/programs/${program.id}`, body);
    expect((await patch({ color: "red" })).status).toBe(400);
    expect((await patch({ cover: "https://example.com/x.png" })).status).toBe(400);
  });

  it("orders programs and topics", async () => {
    const { program, page } = await newPage("One");
    const two = (await as(editor, "post", `/manage/programs/${program.id}/pages`, { title: "Two" })).body;
    await as(editor, "put", `/manage/programs/${program.id}/pages/order`, { ids: [two.id, page.id] });
    const before = (await as(editor, "get", "/manage")).body.map((entry) => entry.id);
    await as(editor, "put", "/manage/programs/order", { ids: [...before].reverse() });
    const after = (await as(editor, "get", "/manage")).body;
    expect(after.map((entry) => entry.id)).toEqual([...before].reverse());
    expect(after.find((entry) => entry.id === program.id).pages.map((entry) => entry.title)).toEqual(["Two", "One"]);
  });

  it("removes a file once nothing uses it", async () => {
    const { program, page } = await newPage();
    const other = (await as(editor, "post", `/manage/programs/${program.id}/pages`, { title: "Other" })).body;
    const { url, size } = (await upload()).body;
    expect(size).toBe(PDF.length);
    const stored = path.join(uploads, path.basename(url));
    const attachment = { type: "attachment", attrs: { url, name: "guide.pdf", size } };
    await save(page, doc(attachment), { publish: true });
    await save(other, doc(attachment));

    await as(editor, "delete", `/manage/pages/${page.id}`);
    expect(fs.existsSync(stored)).toBe(true);
    await as(editor, "delete", `/manage/programs/${program.id}`);
    expect(fs.existsSync(stored)).toBe(false);
    expect((await as(editor, "get", `/manage/pages/${other.id}`)).status).toBe(404);
  });

  it("refuses files whose content does not match their type", async () => {
    const send = (buffer, filename, contentType) =>
      as(editor, "post", "/manage/files").attach("file", buffer, { filename, contentType });
    expect((await send(Buffer.from("<script>"), "x.pdf", "application/pdf")).status).toBe(415);
    expect((await send(Buffer.from("<svg/>"), "x.svg", "image/svg+xml")).status).toBe(415);
    expect((await send(Buffer.from("GIF89a..........."), "x.gif", "image/gif")).status).toBe(201);
  });
});
