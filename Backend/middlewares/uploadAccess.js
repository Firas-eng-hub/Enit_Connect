const path = require("path");
const express = require("express");
const { UPLOADS_DIR } = require("../config/uploads.config");
const { fileAccessRepository } = require("../repositories");
const { findViewer } = require("./authJwt");

// Pages anybody can open use these: profile pictures and logos, partner logos, news and programs.
// Names come from helpers/upload-factory.js.
const PUBLIC_NAME = /^(image|partner-logo|news|program)-/;
// Student documents and resources.
const PRIVATE_NAME = /^(file|admin-doc)-/;
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const INLINE_EXTENSIONS = new Set([...IMAGE_EXTENSIONS, ".pdf"]);

/** The single file name in the path, decoded the way serve-static does. Null for folders. */
const fileName = (requestPath) => {
  try {
    const parts = path.posix.normalize(decodeURIComponent(requestPath)).split("/").filter(Boolean);
    return parts.length === 1 ? parts[0] : null;
  } catch {
    return null;
  }
};

const isPublic = async (name, names) => {
  if (PUBLIC_NAME.test(name)) return true;
  if (PRIVATE_NAME.test(name)) return false;
  // Files from before names had a kind: pictures of people and companies, and news attachments.
  if (IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase())) return !(await fileAccessRepository.isDocument(names));
  return fileAccessRepository.isInNews(names);
};

/** Files are only handed out to people who can see them in the app. Everybody else gets a 404. */
const checkAccess = async (req, res, next) => {
  const name = fileName(req.path);
  // Folders hold old versions and previews, which no page shows.
  if (!name) return res.status(404).end();
  const names = [...new Set([name, encodeURIComponent(name), encodeURI(name)])];
  try {
    if (await isPublic(name, names)) return next();

    const viewer = await findViewer(req);
    if (!viewer) return res.status(401).send({ message: "Sign in to open this file." });
    const allowed =
      !(await fileAccessRepository.isInfected(names)) &&
      (viewer.type === "admin" || (await fileAccessRepository.canRead(viewer, names)));
    if (!allowed) return res.status(404).end();
    res.locals.privateFile = true;
    return next();
  } catch (err) {
    return next(err);
  }
};

const serveFiles = express.static(UPLOADS_DIR, {
  dotfiles: "deny",
  index: false,
  setHeaders: (res, filePath) => {
    const isPrivate = res.locals.privateFile === true;
    // A stored name always holds the same bytes, so public files can stay in any cache.
    res.setHeader("Cache-Control", isPrivate ? "private, no-store" : "public, max-age=2592000, immutable");
    res.setHeader("Cross-Origin-Resource-Policy", isPrivate ? "same-site" : "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Uploaded files are untrusted: never let the browser render them as active content.
    res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
    if (!INLINE_EXTENSIONS.has(path.extname(filePath).toLowerCase())) {
      res.setHeader("Content-Disposition", "attachment");
    }
  },
});

module.exports = [checkAccess, serveFiles];
