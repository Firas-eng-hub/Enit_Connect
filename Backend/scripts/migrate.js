// Apply pending migrations and exit. For hosts that do not run server.js (Vercel).
require("dotenv").config({ path: ".env" });
const { migrate } = require("../db/migrate");
const { pool } = require("../db");

migrate()
  .then(() => console.log("Migrations up to date."))
  .catch((err) => {
    console.error("Migration failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
