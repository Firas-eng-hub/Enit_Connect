// Student document upload (PDF / Word / PNG / JPG).
const { createUpload, DOCUMENT_TYPES } = require("./upload-factory");
const { STUDENT_MAX_FILE_BYTES } = require("../config/documents.config");

const { "image/webp": _webp, ...STUDENT_DOCUMENT_TYPES } = DOCUMENT_TYPES;

module.exports = createUpload({
  field: "file",
  types: STUDENT_DOCUMENT_TYPES,
  maxBytes: STUDENT_MAX_FILE_BYTES,
  prefix: "file",
});
