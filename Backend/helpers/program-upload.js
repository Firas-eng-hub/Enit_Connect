// Images and files for the programs section. Only the programs editor reaches this route.
const { createUpload, GUIDE_TYPES } = require("./upload-factory");

module.exports = createUpload({
  field: "file",
  types: GUIDE_TYPES,
  maxBytes: 10 * 1024 * 1024,
  prefix: "program",
});
