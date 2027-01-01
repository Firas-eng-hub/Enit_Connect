// Resources: files published by admins. Admins manage them, students and companies read the ones
// meant for them. Access is checked by the routers.
const db = require("../db");
const { documentRepository, documentVersionRepository } = require("../repositories");
const documentFiles = require("../helpers/document-files");
const { serverError } = require("../utils/http");

const { AUDIENCES, mapDocumentRow } = documentRepository;

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    serverError(res, err);
  }
};

// ---- Students and companies ----

const listFor = (audience) =>
  handle(async (req, res) => {
    const rows = await documentRepository.listResources(audience);
    res.status(200).send(
      rows.map(mapDocumentRow).map(({ id, title, description, extension, mimeType, sizeBytes, link, createdAt }) => ({
        id,
        title,
        description,
        extension,
        mimeType,
        sizeBytes,
        link,
        createdAt,
      }))
    );
  });

exports.listForStudents = listFor("students");
exports.listForCompanies = listFor("companies");

// ---- Admin ----

exports.listAll = handle(async (req, res) => {
  res.status(200).send((await documentRepository.listAdminFiles()).map(mapDocumentRow));
});

exports.create = handle(async (req, res) => {
  if (!req.file) return res.status(400).send({ message: "No file uploaded." });

  let document = null;
  try {
    const title = String(req.body.title || "").trim().slice(0, 255);
    const audience = req.body.accessLevel || "private";
    if (!title) return res.status(400).send({ message: "Title is required." });
    if (!AUDIENCES.includes(audience)) return res.status(400).send({ message: "Invalid audience." });
    document = await documentRepository.createDocument({
      ...documentFiles.describeUpload(req.file),
      creatorId: req.id,
      creatorName: req.email || "Administrator",
      creatorType: "admin",
      title,
      description: String(req.body.description || "").trim().slice(0, 1000),
      accessLevel: audience,
    });
  } finally {
    if (!document) documentFiles.safeUnlinkPath(req.file.path);
  }
  return res.status(201).send(mapDocumentRow(document));
});

exports.setAudience = handle(async (req, res) => {
  const document = await documentRepository.setAudience(req.params.id, req.body.accessLevel);
  if (!document) return res.status(404).send({ message: "Document not found." });
  return res.status(200).send(mapDocumentRow(document));
});

exports.remove = handle(async (req, res) => {
  const document = await documentRepository.deleteAdminFile(req.params.id);
  if (!document) return res.status(404).send({ message: "Document not found." });
  const versions = await documentVersionRepository.takeLinks(db, document.id);
  documentFiles.removeFiles([document.link, ...versions]);
  return res.status(204).send();
});
