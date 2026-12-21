// Vercel entry point: the whole Express API runs as one function (see vercel.json).
// Migrations do NOT run here; run them with `npm run migrate` in Backend/ (docs/VERCEL.md).
module.exports = require("../Backend/app");
