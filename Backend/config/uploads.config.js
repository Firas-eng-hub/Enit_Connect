const path = require("path");

// Where uploaded files live. UPLOADS_DIR overrides it on hosts whose app
// directory is read-only (Vercel: only /tmp is writable, and it is NOT durable).
module.exports = {
  UPLOADS_DIR: process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.resolve(__dirname, "..", "uploads"),
};
