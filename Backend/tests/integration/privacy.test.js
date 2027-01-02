const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");
const nodemailer = require("../../config/nodemailer.config");

jest.mock("../../config/nodemailer.config", () => ({ sendNotice: jest.fn(), sendConfirmationEmail: jest.fn(), sendRawEmail: jest.fn() }));
jest.mock("../../config/geocoder.config", () => ({ locateInBackground: jest.fn() }));

const PDF = Buffer.from("%PDF-1.4 my private CV");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

describeWithDb("who sees what", () => {
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), "enit-privacy-"));
  let database;
  let app;
  let seed;
  let admin;
  let student;
  let other;
  let company;
  let rival;

  const query = (sql, params) => database.db.query(sql, params).then((result) => result.rows);
  const as = (user, method, url, body) => {
    const call = request(app)[method](url);
    if (user) call.set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const uploadDocument = async (user = student) =>
    (await as(user, "post", "/api/student/documents").field("title", "CV.pdf").attach("file", PDF, { filename: "cv.pdf", contentType: "application/pdf" })).body;
  const uploadImage = (user, url) => as(user, "post", url).attach("image", PNG, { filename: "me.png", contentType: "image/png" });
  const open = async (user, link) => (await as(user, "get", new URL(link, "http://localhost").pathname)).status;
  const onDisk = (link) => fs.existsSync(path.join(uploads, path.basename(link)));

  beforeAll(async () => {
    process.env.UPLOADS_DIR = uploads;
    database = await startDatabase();
    app = require("../../app");
    seed = buildSeed(database.db);
    [admin] = await query("INSERT INTO admins (email, password) VALUES ('boss@example.com', 'x') RETURNING *");
  }, 60000);
  afterAll(async () => {
    await database?.stop();
    fs.rmSync(uploads, { recursive: true, force: true });
  });
  beforeEach(async () => {
    [student, other] = [await seed.student(), await seed.student()];
    [company, rival] = [await seed.company(), await seed.company()];
  });

  describe("files", () => {
    it("only the owner and admins open a document that wasn't sent", async () => {
      const { link } = await uploadDocument();
      expect(await Promise.all([null, student, other, company, admin].map((user) => open(user, link)))).toEqual([401, 200, 404, 404, 200]);
      const res = await as(student, "get", new URL(link, "http://localhost").pathname);
      expect(res.headers["cache-control"]).toBe("private, no-store");
    });

    it("the company that got the application opens the CV, no other one does", async () => {
      const { id, link } = await uploadDocument();
      const offer = await seed.offer(company.id);
      await as(student, "post", `/api/student/apply/${offer.id}`, { body: "I would like to join your team.", cvId: id }).expect(200);
      expect(await Promise.all([company, rival, other].map((user) => open(user, link)))).toEqual([200, 404, 404]);
    });

    it("the people a message was sent to open its attachment", async () => {
      const { id, link } = await uploadDocument();
      await as(student, "post", "/api/mail/compose", {
        subject: "Hello", body: "My CV", recipients: [{ id: other.id, type: "student" }], attachments: [{ documentId: id }],
      }).expect(201);
      expect(await Promise.all([other, company].map((user) => open(user, link)))).toEqual([200, 404]);
    });

    it("resources follow their audience", async () => {
      const added = await as(admin, "post", "/api/admin/documents")
        .field("title", "Guide").field("accessLevel", "students")
        .attach("file", PDF, { filename: "guide.pdf", contentType: "application/pdf" });
      expect(await Promise.all([null, student, company].map((user) => open(user, added.body.link)))).toEqual([401, 200, 404]);
    });

    it("nobody opens an infected file", async () => {
      const { id, link } = await uploadDocument();
      await query("UPDATE documents SET scan_status = 'infected', quarantined = true WHERE id = $1", [id]);
      expect(await Promise.all([student, admin].map((user) => open(user, link)))).toEqual([404, 404]);
    });

    it("old files without a kind in their name: pictures are public, documents aren't", async () => {
      fs.writeFileSync(path.join(uploads, "old logo.png"), PNG);
      fs.writeFileSync(path.join(uploads, "old-scan.png"), PNG);
      fs.writeFileSync(path.join(uploads, "old-news.pdf"), PDF);
      fs.writeFileSync(path.join(uploads, "unknown.pdf"), PDF);
      await query(
        `INSERT INTO documents (creator_id, creator_name, creator_type, title, type, emplacement, link)
         VALUES ($1, 'A', 'student', 'Scan', 'file', 'root', 'http://old.example/uploads/old-scan.png')`,
        [student.id]
      );
      await query(`INSERT INTO news (title, content, docs) VALUES ('Old', 'Old', '[{"link":"http://old.example/uploads/old-news.pdf"}]')`);
      const names = ["old%20logo.png", "old-scan.png", "old-news.pdf", "unknown.pdf"];
      expect(await Promise.all(names.map((name) => open(null, `/uploads/${name}`)))).toEqual([200, 401, 200, 401]);
      expect(await open(student, "/uploads/old-scan.png")).toBe(200);
      expect(await open(student, "/uploads/unknown.pdf")).toBe(404);
    });

    it("a new picture replaces the old file, and nobody can upload for somebody else", async () => {
      const files = () => fs.readdirSync(uploads).filter((name) => name.startsWith("image-"));
      const before = files().length;
      for (const [user, url] of [[student, `/api/student/upload/${student.id}`], [company, `/api/company/upload/${company.id}`]]) {
        for (let i = 0; i < 3; i += 1) expect((await uploadImage(user, url)).status).toBe(200);
      }
      expect(files().length - before).toBe(2);
      expect((await uploadImage(other, `/api/student/upload/${student.id}`)).status).toBe(403);
      expect((await uploadImage(rival, `/api/company/upload/${company.id}`)).status).toBe(403);
      expect(files().length - before).toBe(2);
      const [{ picture }] = await query("SELECT picture FROM students WHERE id = $1", [student.id]);
      expect(await open(null, picture)).toBe(200);
    });
  });

  describe("deleting an account", () => {
    it("removes the files, sessions, mailbox and contact details, and keeps the application readable", async () => {
      const { id, link } = await uploadDocument();
      await uploadImage(student, `/api/student/upload/${student.id}`);
      const [{ picture }] = await query("SELECT picture FROM students WHERE id = $1", [student.id]);
      const offer = await seed.offer(company.id);
      await as(student, "post", `/api/student/apply/${offer.id}`, { body: "I would like to join your team.", cvId: id }).expect(200);
      await as(student, "post", "/api/mail/compose", {
        subject: "Kept", body: "Hello", recipients: [{ id: company.id, type: "company" }], attachments: [{ documentId: id }],
      }).expect(201);
      await as(student, "post", "/api/mail/drafts", { subject: "Only mine", body: "Draft" }).expect(201);
      await query("INSERT INTO refresh_tokens (token, user_id, user_type, expires_at, created_at) VALUES ('t',$1,'Student',now(),now())", [student.id]);
      await query("INSERT INTO saved_searches (user_id, user_type, name) VALUES ($1,'student','Mine')", [student.id]);

      expect((await as(student, "delete", `/api/student/${student.id}`)).status).toBe(200);

      expect([link, picture].map(onDisk)).toEqual([false, false]);
      const left = await Promise.all(
        [
          ["documents", "creator_id"], ["refresh_tokens", "user_id"], ["saved_searches", "user_id"],
          ["notifications", "recipient_id"], ["mailbox_items", "owner_id"],
        ].map(async ([table, column]) => (await query(`SELECT 1 FROM ${table} WHERE ${column} = $1`, [student.id])).length)
      );
      expect(left).toEqual([0, 0, 0, 0, 0]);

      const inbox = (await as(company, "get", "/api/mail/folders/inbox")).body.data;
      expect(inbox).toMatchObject([{ subject: "Kept" }]);
      expect(inbox[0].extra.attachments).toBeUndefined();
      expect(await query("SELECT 1 FROM mail_messages WHERE subject = 'Only mine'")).toEqual([]);

      const [application] = (await as(company, "get", `/api/offers/candidacies?id=${offer.id}`)).body.candidacies;
      expect(application.documents).toEqual([]);
      expect(application.studentSnapshot).toMatchObject({ firstname: student.firstname, lastname: student.lastname });
      expect(application.studentSnapshot).not.toHaveProperty("email");
      expect(application.studentSnapshot).not.toHaveProperty("picture");
    });

    it("by an admin removes the files too", async () => {
      const first = await uploadDocument();
      const second = await uploadDocument(other);
      await as(admin, "delete", `/api/admin/student/${student.id}`).expect(200);
      await as(admin, "post", "/api/admin/student/delete", { deleteArray: [other.id] }).expect(200);
      expect([first.link, second.link].map(onDisk)).toEqual([false, false]);
    });
  });

  describe("recipients", () => {
    const search = async (user, q = "", type = "all") =>
      (await as(user, "get", `/api/mail/recipients?limit=100&type=${type}&q=${encodeURIComponent(q)}`)).body.data;

    it("shows students and companies names only, of active accounts, and only when searching", async () => {
      const pending = await seed.student({ lastname: "Notyet", status: "Pending" });
      expect((await search(student)).map((row) => row.type)).toEqual(["admin"]);
      expect((await search(student, "S")).every((row) => row.type === "admin")).toBe(true);

      const found = await search(company, other.lastname);
      expect(found).toContainEqual({ id: other.id, type: "student", name: `Amine ${other.lastname}`, detail: null });
      expect(JSON.stringify(await search(student, "a", "admin"))).not.toMatch(/boss|@/);
      expect(await search(student, pending.lastname)).toEqual([]);
      // Neither an address nor a wildcard finds anybody.
      expect(await search(student, other.email)).toEqual([]);
      expect(await search(student, "%%")).toEqual([]);
    });

    it("lets admins search by address and see it", async () => {
      expect(await search(admin, other.email)).toMatchObject([{ id: other.id, email: other.email, status: "Active" }]);
    });

    it("hides addresses in the mailbox and refuses accounts that aren't active", async () => {
      const pending = await seed.student({ status: "Pending" });
      const write = (recipient) =>
        as(student, "post", "/api/mail/compose", { subject: "Hi", body: "Hello", recipients: [{ id: recipient.id, type: "student" }] });
      expect((await write(pending)).status).toBe(400);
      expect((await write(other)).status).toBe(201);
      const inbox = (await as(other, "get", "/api/mail/folders/inbox")).body;
      expect(inbox.data[0].sender).toMatchObject({ id: student.id, name: `Amine ${student.lastname}`, email: null });
      expect(JSON.stringify(inbox)).not.toContain("@example.com");
      expect((await as(other, "get", `/api/mail/${inbox.data[0].id}`)).body.sender.email).toBeNull();
    });

    it("logs when an admin reads somebody's mailbox", async () => {
      await as(admin, "get", `/api/mail/folders/inbox?ownerId=${student.id}&ownerType=student`).expect(200);
      const logs = await query("SELECT * FROM mail_audit_logs WHERE target_user_id = $1", [student.id]);
      expect(logs).toMatchObject([{ actor_id: admin.id, action: "read_mailbox" }]);
    });
  });

  it("shows news to its audience, and drafts only to admins", async () => {
    await query("DELETE FROM news");
    const add = (title, status, audience) =>
      query("INSERT INTO news (title, content, status, audience) VALUES ($1,'x',$2,$3)", [title, status, audience]);
    await add("All", "published", ["visitor", "student", "company"]);
    await add("Old", "published", []);
    await add("Companies", "published", ["company"]);
    await add("Draft", "draft", ["visitor"]);
    const titles = async (user) => (await as(user, "get", "/api/admin/news")).body.map((item) => item.title).sort();
    expect(await titles(null)).toEqual(["All", "Old"]);
    expect(await titles(student)).toEqual(["All", "Old"]);
    expect(await titles(company)).toEqual(["All", "Companies", "Old"]);
    expect(await titles(admin)).toEqual(["All", "Companies", "Draft", "Old"]);
  });

  describe("offers", () => {
    it("keep what an edit doesn't mention", async () => {
      const offer = await seed.offer(company.id);
      await query(`UPDATE offers SET end_date = '2027-06-01', docs = '[{"title":"Old"}]' WHERE id = $1`, [offer.id]);
      const change = (body) => as(company, "patch", `/api/offers?id=${offer.id}`, body);
      expect((await change({ title: "A better title" })).status).toBe(200);
      const read = async () => (await as(company, "get", `/api/offers/${offer.id}`)).body;
      expect(await read()).toMatchObject({
        title: "A better title", type: "PFE", start: "2027-02-01", end: "2027-06-01", content: offer.content, docs: [{ title: "Old" }],
      });
      expect((await change({ end: "2026-01-01" })).status).toBe(400);
      expect((await change({ end: "" })).status).toBe(200);
      expect((await read()).end).toBeNull();
    });

    it("list only the reader's own applications", async () => {
      const offer = await seed.offer(company.id);
      for (const user of [student, other]) {
        await as(user, "post", `/api/student/apply/${offer.id}`, { body: "I would like to join your team." }).expect(200);
      }
      const seen = async (user) =>
        (await as(user, "get", "/api/offers")).body.find((row) => row.id === offer.id).candidacies.map((c) => c.studentId).sort();
      expect(await seen(student)).toEqual([student.id]);
      expect(await seen(rival)).toEqual([]);
      expect(await seen(company)).toEqual([student.id, other.id].sort());
    });

    it("can be published ten times an hour", async () => {
      const publish = () =>
        as(company, "post", "/api/offers", { title: "An internship", type: "PFE", start: "2027-02-01", content: "A long enough description" });
      const statuses = [];
      for (let i = 0; i < 11; i += 1) statuses.push((await publish()).status);
      expect(statuses).toEqual([...Array(10).fill(201), 429]);
    });
  });
});
