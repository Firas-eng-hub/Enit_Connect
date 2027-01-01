const { documentAuditRepository, documentRepository, studentDocumentRepository } = require("../repositories");
const documentFiles = require("../helpers/document-files");
const { initialScanState, startScan } = require("../helpers/document-scan");
const limits = require("../config/documents.config");
const { serverError } = require("../utils/http");

const MAX_TITLE = 255;

// `code` lets the app show its own translated text.
const FAILURES = {
  not_found: [404, "Document not found."],
  too_many_files: [409, `You can keep ${limits.STUDENT_MAX_FILES} files. Delete one to add another.`],
  storage_full: [409, "You don't have enough space left. Delete a file to make room."],
};

const sendFailure = (res, code) => {
  const [status, message] = FAILURES[code];
  return res.status(status).send({ message, code });
};

const logAction = (req, document, action) =>
  documentAuditRepository.createLog({
    documentId: document.id,
    actorId: req.id,
    actorType: "student",
    action,
    metadata: { title: document.title },
  });

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    serverError(res, err);
  }
};

/** Runs `store` with the uploaded file and deletes that file again if it wasn't kept. */
const withUpload = (store) =>
  handle(async (req, res) => {
    if (!req.file) return res.status(400).send({ message: "No file uploaded." });
    let result = null;
    try {
      result = await store(req, { ...documentFiles.describeUpload(req.file), ...initialScanState() });
    } finally {
      if (!result?.document) documentFiles.safeUnlinkPath(req.file.path);
    }
    if (result.error) return sendFailure(res, result.error);

    const { document, unused = [], action, status } = result;
    documentFiles.removeFiles(unused);
    startScan({
      documentId: document.id,
      link: document.link,
      filePath: req.file.path,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
    });
    await logAction(req, document, action);
    return res.status(status).send(documentRepository.mapDocumentRow(document));
  });

exports.list = handle(async (req, res) => {
  const rows = await studentDocumentRepository.list(req.id);
  res.status(200).send({
    items: rows.map(documentRepository.mapDocumentRow),
    usage: { files: rows.length, bytes: rows.reduce((sum, row) => sum + Number(row.size_bytes || 0), 0) },
    limits: {
      files: limits.STUDENT_MAX_FILES,
      bytes: limits.STUDENT_MAX_TOTAL_BYTES,
      fileBytes: limits.STUDENT_MAX_FILE_BYTES,
    },
  });
});

exports.upload = withUpload(async (req, file) => {
  const title = String(req.body.title || "").trim() || req.file.originalname;
  const result = await studentDocumentRepository.add(req.id, { ...file, title: title.slice(0, MAX_TITLE) });
  return { ...result, action: "upload", status: 201 };
});

exports.replace = withUpload(async (req, file) => {
  const result = await studentDocumentRepository.replace(req.id, req.params.id, file);
  return { ...result, action: "replace", status: 200 };
});

exports.rename = handle(async (req, res) => {
  const document = await studentDocumentRepository.rename(req.id, req.params.id, req.body.title);
  if (!document) return sendFailure(res, "not_found");
  return res.status(200).send(documentRepository.mapDocumentRow(document));
});

exports.remove = handle(async (req, res) => {
  const result = await studentDocumentRepository.remove(req.id, req.params.id);
  if (result.error) return sendFailure(res, result.error);
  documentFiles.removeFiles(result.unused);
  await logAction(req, result.document, "delete");
  return res.status(204).send();
});
