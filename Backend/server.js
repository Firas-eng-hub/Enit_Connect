const http = require('http');
const app = require('./app');
const db = require('./db');
const { migrate } = require('./db/migrate');
const sseManager = require('./helpers/sse.manager');
const reminders = require('./helpers/reminders');

const PORT = process.env.PORT || 3000;
// Must stay below the container's stop_grace_period (deploy/docker-compose.yml: 20s),
// otherwise Docker SIGKILLs us before the pool is drained.
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS || 10000);

const server = http.createServer(app);

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.locals.shuttingDown = true; // /ready now answers 503
  console.log(`${signal} received: shutting down gracefully.`);

  // Stop accepting new connections; resolves once in-flight requests finish.
  const closed = new Promise((resolve) => server.close(resolve));

  // SSE streams never finish on their own: end them so server.close can complete.
  const streams = sseManager.closeAll();
  if (streams) console.log(`Closed ${streams} SSE stream(s).`);
  server.closeIdleConnections();

  const timedOut = await Promise.race([
    closed.then(() => false),
    new Promise((resolve) => setTimeout(() => resolve(true), SHUTDOWN_TIMEOUT_MS).unref()),
  ]);
  if (timedOut) {
    console.warn(`Requests still open after ${SHUTDOWN_TIMEOUT_MS}ms: closing them.`);
    server.closeAllConnections();
  }

  try {
    await db.pool.end();
  } catch (err) {
    console.error('Error closing the Postgres pool:', err.message);
  }
  console.log('Shutdown complete.');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

db.checkConnection()
  .then(async () => {
    console.log("Postgres connection OK.");
    await migrate();
    server.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}.`);
      reminders.startTimer();
    });
  })
  .catch((err) => {
    console.error("Postgres connection failed:", err);
    process.exit(1);
  });
