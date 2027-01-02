// File handling shared by the student and admin document controllers.
//
// Rules that keep private documents private:
// - Every stored file has an unguessable name (`file-<uuid>.<ext>`), and a URL always serves the
//   same bytes: replacing a document gives it a NEW file and URL, so a link in an old message or
//   application never shows newer content.
// - Legacy version files in uploads/versions/ (predictable names) are blocked from static serving
//   in app.js. They are only ever deleted, together with their document.

const path = require("path");
const fs = require("fs");

const { UPLOADS_DIR } = require("../config/uploads.config");
const LEGACY_VERSIONS_DIR = path.join(UPLOADS_DIR, "versions");
const THUMBNAILS_DIR = path.join(UPLOADS_DIR, "thumbnails");

const normalizeBaseUrl = (value) => String(value || "").replace(/\/+$/, "");

const getFileBaseUrl = () =>
  normalizeBaseUrl(process.env.FILE_BASE_URL || process.env.BASE_URL || process.env.APP_URL || "");

const buildUploadLink = (filename) => `${getFileBaseUrl()}/uploads/${filename}`;

const getLinkPathname = (link) => {
  if (!link) return null;
  try {
    return new URL(String(link), "http://localhost").pathname;
  } catch (err) {
    return null;
  }
};

// Absolute on-disk path of the file a stored link points to (inside uploads/), or null.
const resolveUploadPath = (link) => {
  const pathname = getLinkPathname(link);
  if (!pathname) return null;
  const name = path.posix.basename(pathname);
  if (!name || name === "." || name === ".." || name === "uploads") return null;
  let dir = UPLOADS_DIR;
  if (/\/uploads\/versions\/[^/]+$/.test(pathname)) dir = LEGACY_VERSIONS_DIR;
  if (/\/uploads\/thumbnails\/[^/]+$/.test(pathname)) dir = THUMBNAILS_DIR;
  return path.join(dir, name);
};

const safeUnlinkPath = (filePath) => {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    // Best-effort cleanup; never fail the request on filesystem cleanup.
  }
};

/** Delete the files behind stored links. Links to other sites are left alone. */
const removeFiles = (links) =>
  links
    .filter((link) => getLinkPathname(link)?.includes("/uploads/"))
    .forEach((link) => safeUnlinkPath(resolveUploadPath(link)));

/** What a fresh multer upload is stored as. The extension is the one the upload allowlist assigned. */
const describeUpload = (file) => ({
  link: buildUploadLink(file.filename),
  extension: path.extname(file.filename).slice(1).toLowerCase(),
  mimeType: file.mimetype,
  size: String(file.size),
  sizeBytes: file.size,
});

module.exports = {
  UPLOADS_DIR,
  LEGACY_VERSIONS_DIR,
  buildUploadLink,
  resolveUploadPath,
  safeUnlinkPath,
  removeFiles,
  describeUpload,
};
