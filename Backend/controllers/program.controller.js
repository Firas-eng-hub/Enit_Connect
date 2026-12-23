const fs = require("fs");
const path = require("path");
const { UPLOADS_DIR } = require("../config/uploads.config");
const { programRepository } = require("../repositories");
const { serverError } = require("../utils/http");
const { parseRichContent, RichContentError } = require("../utils/rich-content");

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    serverError(res, err);
  }
};

const notFound = (res, what) => res.status(404).send({ message: `${what} not found.`, code: "not_found" });
const sendFound = (res, found, what = "Topic") => (found ? res.status(200).send(found) : notFound(res, what));

/** Best effort: a file that can't be removed must not fail the request that dropped it. */
const removeUnusedUploads = async (names) => {
  if (!names.length) return;
  try {
    const unused = await programRepository.findUnusedUploads(names);
    await Promise.allSettled(unused.map((name) => fs.promises.unlink(path.join(UPLOADS_DIR, path.basename(name)))));
  } catch (err) {
    console.error("Program upload cleanup failed:", err.message);
  }
};

// ---- Students ----

exports.listPrograms = handle(async (req, res) => {
  res.status(200).send(await programRepository.listPublished());
});

exports.getPage = handle(async (req, res) => sendFound(res, await programRepository.findPublishedPage(req.params.id)));

// ---- Editor ----

exports.listDrafts = handle(async (req, res) => {
  res.status(200).send(await programRepository.listDrafts());
});

exports.createProgram = handle(async (req, res) => {
  res.status(201).send(await programRepository.createProgram(req.body));
});

exports.updateProgram = handle(async (req, res) => {
  const result = await programRepository.updateProgram(req.params.id, req.body);
  if (!result) return notFound(res, "Program");
  await removeUnusedUploads(result.uploads);
  return res.status(200).send(result.program);
});

exports.deleteProgram = handle(async (req, res) => {
  const result = await programRepository.deleteProgram(req.params.id);
  if (!result) return notFound(res, "Program");
  await removeUnusedUploads(result.uploads);
  return res.status(200).send({ message: "Program deleted." });
});

exports.orderPrograms = handle(async (req, res) => {
  await programRepository.orderPrograms(req.body.ids);
  res.status(200).send({ message: "Order saved." });
});

exports.createPage = handle(async (req, res) => {
  const page = await programRepository.createPage(req.params.id, req.body.title);
  return page ? res.status(201).send(page) : notFound(res, "Program");
});

exports.orderPages = handle(async (req, res) => {
  await programRepository.orderPages(req.params.id, req.body.ids);
  res.status(200).send({ message: "Order saved." });
});

exports.getDraft = handle(async (req, res) => sendFound(res, await programRepository.findDraft(req.params.id)));

exports.savePage = handle(async (req, res) => {
  const { title, publish } = req.body;
  let content;
  try {
    content = parseRichContent(req.body.content);
  } catch (err) {
    if (err instanceof RichContentError) return res.status(400).send({ message: err.message, code: "bad_content" });
    throw err;
  }
  return sendFound(res, await programRepository.savePage(req.params.id, { title, content, publish }));
});

exports.unpublishPage = handle(async (req, res) =>
  sendFound(res, await programRepository.unpublishPage(req.params.id))
);

exports.deletePage = handle(async (req, res) => {
  const result = await programRepository.deletePage(req.params.id);
  if (!result) return notFound(res, "Topic");
  await removeUnusedUploads(result.uploads);
  return res.status(200).send({ message: "Topic deleted." });
});

exports.uploadFile = (req, res) => {
  if (!req.file) return res.status(400).send({ message: "No file uploaded." });
  return res.status(201).send({ url: `/uploads/${req.file.filename}`, size: req.file.size });
};
