const router = require("express").Router();
const { createHash, timingSafeEqual } = require("crypto");
const { runDaily } = require("../helpers/reminders");

const digest = (value) => createHash("sha256").update(String(value)).digest();

/** Vercel's cron sends CRON_SECRET (vercel.json, "crons"). Without the secret the route doesn't exist. */
const onlyCron = (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(404).send({ message: "Not found." });
  if (!timingSafeEqual(digest(req.headers.authorization || ""), digest(`Bearer ${secret}`))) {
    return res.status(401).send({ message: "Unauthorized!" });
  }
  return next();
};

router.get("/daily", onlyCron, async (req, res) => {
  const result = await runDaily();
  console.log("Daily reminders:", JSON.stringify(result));
  res.status(200).send(result);
});

module.exports = router;
