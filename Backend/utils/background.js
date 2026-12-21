const { waitUntil } = require("@vercel/functions");

/**
 * Keep work that outlives the HTTP response (emails, broadcasts) running.
 * A normal server just lets the promise run. Vercel freezes the function once
 * the response is sent, so there the promise must be registered with waitUntil.
 */
const runInBackground = (promise) => {
  if (process.env.VERCEL) waitUntil(promise);
  return promise;
};

module.exports = { runInBackground };
