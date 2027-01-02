# Vercel hosting (test environment)

One Vercel project serves everything on one origin: `frontend/dist` as static files and the Express API
(`api/index.js` → `Backend/app.js`) as a single function. Config: `vercel.json`, `.vercelignore`.
The database is Neon Postgres (free plan), connected through the Vercel Marketplace.

## Deploy

1. Apply migrations first (the function never runs them): `cd Backend && DATABASE_URL=<unpooled Neon URL> npm run migrate`.
   Always before deploying: signed-in requests fail while a new table is missing.
2. From the repo root: `npx vercel deploy --prod`

## Differences from the Docker production setup

- **Uploads are not durable.** `UPLOADS_DIR=/tmp/uploads` is per-instance and wiped on recycle. Durable files need object storage.
- **Request bodies are capped at 4.5 MB** by Vercel, below the app's 10 MB limit.
- **No live notification stream.** The build sets `VITE_DISABLE_SSE=true`; the bell checks every 2 minutes while the tab is used, and push messages refresh it at once.
- **Rate limits are per instance** (in-memory), so weaker than on one server.
- Work after the response (emails, broadcasts) must go through `Backend/utils/background.js`, or Vercel may freeze it.

## Environment variables

`DATABASE_URL`, `JWT_SECRET`, `EMAIL_USER`, `EMAIL_PASS`, `GEOAPIFY_API_KEY`, `FRONTEND_URL`/`BASE_URL`/`APP_URL`/`FILE_BASE_URL`
(all the site URL), `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`, `TRUST_PROXY=1`, `UPLOADS_DIR=/tmp/uploads`,
`PG_POOL_MAX=3`, `PG_POOL_TIMEOUT=15000`, `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` (device notifications, `npx web-push generate-vapid-keys`; empty = off),
`CRON_SECRET` (a long random value; Vercel sends it to `/api/cron/daily`, the daily reminders scheduled in `vercel.json`; empty = no reminders),
`ADMIN_LOGIN_CODE` (`off` = admins sign in without the emailed code), `PROGRAM_EDITOR_EMAIL` (the student account that writes the programs section).
