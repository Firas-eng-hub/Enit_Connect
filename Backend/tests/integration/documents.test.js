const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");
const { bearer, buildSeed, describeWithDb, startDatabase } = require("../helpers/integration");

jest.mock("../../config/nodemailer.config", () => ({
  sendNotice: jest.fn(),
  sendConfirmationEmail: jest.fn(),
  sendRawEmail: jest.fn(async () => ({ success: true })),
  sendSearchEmail: jest.fn(),
}));

const MB = 1024 * 1024;
const pdf = (bytes = 2000) => Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(bytes - 9, 32)]);

describeWithDb("documents", () => {
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), "enit-uploads-"));
  let database;
  let app;
  let seed;
  let student;
  let company;
  let admin;

  const as = (user, method, url, body) => {
    const call = request(app)[method](url).set("Authorization", bearer(user.id));
    return body ? call.send(body) : call;
  };
  const upload = (user, { url = "/api/student/documents", content = pdf(), title = "My CV.pdf", ...fields } = {}) => {
    const call = as(user, "post", url).field("title", title);
    Object.entries(fields).forEach(([key, value]) => call.field(key, value));
    return call.attach("file", content, { filename: "cv.pdf", contentType: "application/pdf" });
  };
  const onDisk = (link) => fs.existsSync(path.join(uploads, path.basename(link)));
  const list = async (user = student) => (await as(user, "get", "/api/student/documents")).body;

  beforeAll(async () => {
    process.env.UPLOADS_DIR = uploads;
    database = await startDatabase();
    app = require("../../app");
    seed = buildSeed(database.db);
    admin = (
      await database.db.query("INSERT INTO admins (email, password) VALUES ('admin@example.com', 'x') RETURNING *")
    ).rows[0];
  }, 60000);
  afterAll(async () => {
    await database?.stop();
    fs.rmSync(uploads, { recursive: true, force: true });
  });

  beforeEach(async () => {
    student = await seed.student();
    company = await seed.company();
  });

  describe("My documents", () => {
    it("uploads, renames and deletes a file", async () => {
      const added = await upload(student);
      expect(added.status).toBe(201);
      expect(added.body).toMatchObject({ title: "My CV.pdf", extension: "pdf", sizeBytes: 2000 });

      const renamed = await as(student, "patch", `/api/student/documents/${added.body.id}`, { title: "CV 2027" });
      expect(renamed.body.title).toBe("CV 2027");
      expect(await list()).toMatchObject({
        items: [{ id: added.body.id, title: "CV 2027" }],
        usage: { files: 1, bytes: 2000 },
        limits: { files: 10, bytes: 20 * MB, fileBytes: 5 * MB },
      });

      expect((await as(student, "delete", `/api/student/documents/${added.body.id}`)).status).toBe(204);
      expect((await list()).items).toEqual([]);
      expect(onDisk(added.body.link)).toBe(false);
    });

    it("keeps other students out", async () => {
      const { body: doc } = await upload(student);
      const other = await seed.student();
      const url = `/api/student/documents/${doc.id}`;
      expect((await as(other, "patch", url, { title: "Mine" })).status).toBe(404);
      expect((await as(other, "delete", url)).status).toBe(404);
      expect((await upload(other, { url: `${url}/file` })).status).toBe(404);
      expect((await list(other)).items).toEqual([]);
      expect(onDisk(doc.link)).toBe(true);
    });

    it("refuses a file over 5 MB", async () => {
      expect((await upload(student, { content: pdf(5 * MB + 1) })).status).toBe(413);
    });

    it("stops at 10 files, also when they arrive at once, and leaves nothing behind", async () => {
      const before = fs.readdirSync(uploads).length;
      const results = await Promise.all(Array.from({ length: 12 }, () => upload(student)));
      expect(results.filter((res) => res.status === 201)).toHaveLength(10);
      const refused = results.filter((res) => res.status === 409);
      expect(refused.map((res) => res.body.code)).toEqual(["too_many_files", "too_many_files"]);
      expect(fs.readdirSync(uploads).length - before).toBe(10);
    });

    it("stops at 20 MB in total, and still lets a file be replaced by a smaller one", async () => {
      const docs = [];
      for (let i = 0; i < 4; i += 1) docs.push((await upload(student, { content: pdf(5 * MB) })).body);
      expect((await upload(student)).body.code).toBe("storage_full");

      const url = `/api/student/documents/${docs[0].id}/file`;
      expect((await upload(student, { url })).status).toBe(200);
      expect((await list()).usage).toEqual({ files: 4, bytes: 15 * MB + 2000 });
    });

    it("lets someone over the new limit shrink a file but not grow it", async () => {
      const { body: doc } = await upload(student);
      await database.db.query(
        `INSERT INTO documents (creator_id, creator_name, creator_type, title, type, emplacement, size_bytes)
         VALUES ($1, 'A', 'student', 'Old', 'file', 'An old folder', $2)`,
        [student.id, 30 * MB]
      );
      expect((await list()).items).toHaveLength(2);
      const url = `/api/student/documents/${doc.id}/file`;
      expect((await upload(student, { url, content: pdf(1000) })).status).toBe(200);
      expect((await upload(student, { url, content: pdf(3000) })).body.code).toBe("storage_full");
    });

    it("deletes the old file and its old versions when a file is replaced", async () => {
      const { body: doc } = await upload(student);
      fs.writeFileSync(path.join(uploads, "file-old.pdf"), "old");
      await database.db.query("INSERT INTO document_versions (document_id, version, link) VALUES ($1, 1, $2)", [
        doc.id,
        "/uploads/file-old.pdf",
      ]);
      const replaced = await upload(student, { url: `/api/student/documents/${doc.id}/file` });
      expect(replaced.body).toMatchObject({ id: doc.id, title: "My CV.pdf" });
      expect(replaced.body.link).not.toBe(doc.link);
      expect([doc.link, "file-old.pdf", replaced.body.link].map(onDisk)).toEqual([false, false, true]);
    });

    it("keeps a file that was sent in a message", async () => {
      const { body: doc } = await upload(student);
      const sent = await as(student, "post", "/api/mail/compose", {
        subject: "Hello",
        body: "My CV",
        recipients: [{ id: company.id, type: "company" }],
        attachments: [{ documentId: doc.id }],
      });
      expect(sent.status).toBe(201);
      await upload(student, { url: `/api/student/documents/${doc.id}/file` });
      expect(onDisk(doc.link)).toBe(true);
    });
  });

  describe("CV and portfolio on an application", () => {
    const apply = async (body, who = student) => {
      const offer = await seed.offer(company.id);
      const res = await as(who, "post", `/api/student/apply/${offer.id}`, { body: "Hello", ...body });
      return { offer, res };
    };
    const received = async (offer) =>
      (await as(company, "get", `/api/applications/offer/${offer.id}`)).body.applications[0];

    it("shows both to the company, which keeps the CV after the student deletes it", async () => {
      const { body: doc } = await upload(student);
      const { offer, res } = await apply({ cvId: doc.id, portfolioUrl: "https://amine.example.com" });
      expect(res.status).toBe(200);
      await as(student, "delete", `/api/student/documents/${doc.id}`);

      const expected = {
        cv: { title: "My CV.pdf", link: doc.link, extension: "pdf", sizeBytes: 2000 },
        portfolioUrl: "https://amine.example.com",
      };
      expect(await received(offer)).toMatchObject(expected);
      expect((await as(student, "get", "/api/applications")).body[0]).toMatchObject(expected);
      expect(onDisk(doc.link)).toBe(true);
    });

    it("works without either", async () => {
      const { offer, res } = await apply({ portfolioUrl: "" });
      expect(res.status).toBe(200);
      expect(await received(offer)).toMatchObject({ cv: null, portfolioUrl: null });
    });

    it("refuses someone else's file, a picture, a blocked file and an unsafe link", async () => {
      const { body: doc } = await upload(student);
      const other = await seed.student();
      expect((await apply({ cvId: doc.id }, other)).res.body.code).toBe("cv_missing");
      await database.db.query("UPDATE documents SET quarantined = TRUE WHERE id = $1", [doc.id]);
      expect((await apply({ cvId: doc.id })).res.body.code).toBe("cv_blocked");
      await database.db.query("UPDATE documents SET extension = 'png' WHERE id = $1", [doc.id]);
      expect((await apply({ cvId: doc.id })).res.body.code).toBe("cv_format");
      expect((await apply({ portfolioUrl: "javascript:alert(1)" })).res.status).toBe(400);
      expect((await as(student, "get", "/api/applications")).body).toEqual([]);
    });

    it("hides both once the student deleted their account", async () => {
      const { body: doc } = await upload(student);
      const { offer } = await apply({ cvId: doc.id, portfolioUrl: "https://amine.example.com" });
      await database.db.query("UPDATE offer_candidacies SET student_id = NULL WHERE offer_id = $1", [offer.id]);
      expect(await received(offer)).toMatchObject({ cv: null, portfolioUrl: null });
    });
  });

  describe("Resources", () => {
    const publish = (fields) => upload(admin, { url: "/api/admin/documents", ...fields });
    const titles = async (user, role) =>
      (await as(user, "get", `/api/${role}/resources`)).body.map((entry) => entry.title);

    it("shows each audience its own files, and nobody the private ones", async () => {
      await publish({ title: "Students only", accessLevel: "students" });
      await publish({ title: "Companies only", accessLevel: "companies" });
      await publish({ title: "Draft" });
      const both = (await publish({ title: "Both", accessLevel: "everyone" })).body;

      expect((await titles(student, "student")).sort()).toEqual(["Both", "Students only"]);
      expect((await titles(company, "company")).sort()).toEqual(["Both", "Companies only"]);

      await as(admin, "patch", `/api/admin/documents/${both.id}`, { accessLevel: "companies" });
      expect(await titles(student, "student")).toEqual(["Students only"]);

      expect((await as(admin, "delete", `/api/admin/documents/${both.id}`)).status).toBe(204);
      expect(await titles(company, "company")).toEqual(["Companies only"]);
      expect(onDisk(both.link)).toBe(false);
    });

    it("refuses an unknown audience and keeps no file", async () => {
      const before = fs.readdirSync(uploads).length;
      expect((await publish({ accessLevel: "public" })).status).toBe(400);
      expect(fs.readdirSync(uploads).length).toBe(before);
    });

    it("gives admins no access to student files, and students none to the admin list", async () => {
      const { body: doc } = await upload(student);
      expect((await as(admin, "patch", `/api/admin/documents/${doc.id}`, { accessLevel: "everyone" })).status).toBe(404);
      expect((await as(admin, "delete", `/api/admin/documents/${doc.id}`)).status).toBe(404);
      expect((await as(student, "get", "/api/admin/documents")).status).toBe(401);
      expect((await as(student, "get", "/api/company/resources")).status).toBe(401);
    });
  });
});
