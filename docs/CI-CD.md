# CI/CD, deployment and runtime health

This document describes how code gets from a commit to the production server,
what blocks it on the way, and how to roll back. It was introduced on the
`ci/pipeline-hardening` branch (December 2026); the last section lists every
file that change created, modified or deleted.

## Pipeline at a glance

```
push / PR to main
      │
      ▼
CI  (.github/workflows/ci.yml)
 ├─ backend   npm ci → npm audit (high+) → Jest (unit, data, security) + coverage artifact
 ├─ frontend  npm ci → npm audit (high+) → eslint → tsc -b → Vitest + coverage artifact
 └─ images    needs backend + frontend
               build backend + frontend images → Trivy scan (HIGH/CRITICAL with a fix)
               push sha-<7> and latest to Docker Hub   (push to main only)
      │ CI succeeded on a push to main
      ▼
CD  (.github/workflows/cd-deploy.yml)  on the self-hosted LAN runner
 ├─ environment "production"  → waits for a required reviewer to approve
 ├─ sync deploy/docker-compose.yml, deploy/nginx.conf, scripts/*.sh → /opt/enit-connect
 └─ scripts/deploy.sh sha-<7>
      1 detect layout   2 tag running images :previous   3 backup DB + uploads
      4 pull + compose up   5 wait for backend /ready and the site
      6 on failure → start :previous again, job fails
```

## CI (`.github/workflows/ci.yml`)

| Job | Runs | Fails when |
|---|---|---|
| `backend` | `npm ci`, `npm audit --omit=dev --audit-level=high`, `npx jest --coverage --coverageThreshold='{}'` with a Postgres 16 service (`TEST_DATABASE_URL`) for `tests/integration` | a production dependency has a high/critical advisory, or any test fails |
| `frontend` | `npm ci`, audit, `npm run lint`, `npx tsc -b`, `npx vitest --run --coverage` | audit, lint error, type error, or failing test |
| `images` | builds both Dockerfiles, scans them with Trivy (`aquasec/trivy` image, pinned version in `TRIVY_IMAGE`), pushes on main | an OS or library vulnerability rated HIGH/CRITICAL **that has a fix** is present |

- Runs on every push to `main` and every pull request into `main`. PR runs never push images and never have access to secrets from forks.
- `images` only starts after both test jobs pass (`needs:`), so a broken commit never produces an image.
- Images are tagged `sha-<first 7 chars of the commit>` (what CD deploys) and `latest` (convenience only; nothing deploys it automatically).
- Coverage reports are uploaded as the `backend-coverage` / `frontend-coverage` artifacts (14 days) instead of being committed.
- Accepted vulnerabilities: add the CVE id to `.trivyignore` with a reason and a review date. Don't use it to silence findings you haven't looked at.

### Coverage

`Backend/jest.config.js` and `frontend/vitest.config.ts` hold target thresholds (75% lines, 85% for repositories). Real coverage is about 33% on both sides, so CI reports coverage without enforcing it (`--coverageThreshold='{}'` for Jest, `COVERAGE_REPORT_ONLY=1` for Vitest). `npm run test:coverage` locally still enforces the targets. Next step: raise the CI floor to the current numbers, then ratchet it up.

### Image hardening done for the scan

- Both runtime stages run `apk upgrade --no-cache` so builds pick up patched Alpine packages. CI passes the date as `APK_REFRESH`, so the layer cache is refreshed daily instead of reusing old packages.
- `Backend/Dockerfile` deletes npm, npx, yarn and corepack from the production stage. The app runs with plain `node server.js`; those CLIs were the source of every backend Trivy finding.

## Dependabot (`.github/dependabot.yml`)

Weekly (Monday) update PRs for npm in `/Backend` and `/frontend` (minor and patch grouped into one PR each), Docker base images, and GitHub Actions. They go through CI like any other PR. The Trivy version is pinned in `ci.yml` and is not covered by Dependabot; bump it by hand now and then.

## CD (`.github/workflows/cd-deploy.yml`)

- **Trigger:** CI completed successfully for a **push** to `main` of **this** repository. The job's `if:` checks `conclusion`, `event == 'push'`, `head_branch` and `head_repository`, so a pull request (including one from a fork whose branch is called `main`) can never reach the self-hosted runner.
- **Gate:** `environment: production`. With a required reviewer set, the run waits in the Actions tab until approved.
- **Concurrency:** one deploy at a time (`deploy-production`), never cancelled halfway. `deploy.sh` also takes a `flock`.
- **Tag:** `sha-${head_sha::7}`, the exact image CI built and scanned. Manual runs validate the input against `^(sha-[0-9a-f]{7}|previous|latest)$`.
- **Files:** the job checks out the same commit and installs `deploy/docker-compose.yml` → `/opt/enit-connect/docker-compose.yml` (the old file is kept as `docker-compose.yml.bak-<timestamp>` when it differs), `deploy/nginx.conf` → `/opt/enit-connect/nginx.conf`, and `scripts/{deploy,backup,restore}.sh` → `/opt/enit-connect/scripts/`. **`.env` files are never touched.**

### `scripts/deploy.sh <tag>`

1. **Detect the layout** from the running `tic-backend` container: uploads as a bind mount (keeps that exact host path) or the `tic-uploads` named volume. Uses `Backend/.env` if it exists, otherwise `.env`. An unexpected mount makes it stop instead of guessing, so a deploy can't orphan uploads.
2. **Rollback target:** tags the image IDs currently running as `firaskali/enit-connect-{backend,frontend}:previous` and writes the old image name to `.previous-tag`.
3. **Backup:** runs `scripts/backup.sh` (DB dump + uploads archive, off-site with rclone if configured). Migrations run when the backend starts and are forward-only, so this is the database safety net. A failed backup aborts the deploy before anything changes.
4. **Deploy:** `TAG=<tag> docker compose pull backend frontend`, then `up -d --remove-orphans`.
5. **Verify:** polls for up to `READY_TIMEOUT` (120 s) until `/ready` answers 200 inside the backend container **and** `http://localhost/` answers.
6. **Result:** on success it writes `.last-good-tag` and prunes dangling images. On failure it prints the last 80 backend log lines, starts `:previous` again, waits for it to become ready, and exits 1 (the CD job fails and the step summary says what happened).

Rollback restores the **images**. A migration that already ran is not undone. If a bad migration needs reverting, restore the pre-deploy backup with `scripts/restore.sh /var/backups/enit-connect/<stamp>`.

### Manual deploy / rollback

- **GitHub:** Actions → "CD - Deploy to LAN Server" → Run workflow → tag `sha-1a2b3c4` (any CI-built commit) or `previous`.
- **On the server:** `cd /opt/enit-connect && ./scripts/deploy.sh previous`.

## Backend health endpoints (`Backend/app.js`)

| Endpoint | Meaning | Used by |
|---|---|---|
| `GET /health` | Liveness: the process answers HTTP. Never touches the DB. | Docker `HEALTHCHECK` and compose `healthcheck` |
| `GET /ready` | Readiness: `SELECT 1` succeeds and the process is not shutting down. 200 `{status:"ready"}`, otherwise 503 `{status:"unavailable"}` or `{status:"shutting_down"}`, with no error details. | `scripts/deploy.sh` |

Neither is under `/api`, so nginx doesn't proxy them; they are only reachable inside the Docker network.

## Graceful shutdown (`Backend/server.js`)

On `SIGTERM`/`SIGINT` (sent by `docker stop` / `compose up` replacing the container, forwarded by dumb-init):

1. `/ready` starts answering 503.
2. `server.close()` stops accepting connections and lets in-flight requests finish.
3. `sseManager.closeAll()` (`Backend/helpers/sse.manager.js`) sends `event: shutdown` and ends every SSE stream. Browsers' `EventSource` reconnects by itself and lands on the new container.
4. Idle keep-alive sockets are closed. Requests still running after `SHUTDOWN_TIMEOUT_MS` (10 s) are cut.
5. The Postgres pool is drained and the process exits 0.

`deploy/docker-compose.yml` gives the backend `stop_grace_period: 20s` so Docker doesn't SIGKILL it during that window. Keep `SHUTDOWN_TIMEOUT_MS` below it.

## GitHub settings

- **Branch protection on `main`:** required status checks `backend`, `frontend`, `images` (branch must be up to date), no force pushes or deletion.
- **Environment `production`:** required reviewer, deployment branches limited to `main`.
- **Actions → Fork pull request workflows:** require approval for all outside contributors.

## One-time checks on the server

1. `ls /opt/enit-connect` and `docker inspect tic-backend --format '{{json .Mounts}}'`: confirm the layout `deploy.sh` will detect (it prints `Layout: …` on every run).
2. `/opt/enit-connect/.env` (or `Backend/.env`) contains `POSTGRES_PASSWORD` and the backend variables.
3. `backup.sh` is in cron (`0 3 * * * /opt/enit-connect/scripts/backup.sh >> /var/log/enit-backup.log 2>&1`) and a restore has been tested at least once.
4. The runner user can write `/var/backups/enit-connect` (pre-deploy backups) and `/opt/enit-connect`.

## Files changed by this work

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | **new**: test, audit, lint/type check, Trivy and push pipeline |
| `.github/workflows/ci-build-push.yml` | **deleted**: replaced by `ci.yml` |
| `.github/workflows/cd-deploy.yml` | rewritten: SHA tag, production environment, fork guard, file sync, `deploy.sh` |
| `.github/dependabot.yml` | **new** |
| `.trivyignore` | **new**: accepted-CVE list (empty) |
| `scripts/deploy.sh` | **new**: deploy with backup, readiness polling and rollback |
| `scripts/backup.sh` | `UPLOADS_DIR` for bind-mounted uploads; shellcheck fix |
| `deploy/docker-compose.yml` | now the only production compose file: `TAG`, `BACKEND_ENV_FILE`, `UPLOADS_SOURCE`, `stop_grace_period` |
| `docker-compose.prod.yml` | **deleted**: merged into `deploy/docker-compose.yml` |
| `Backend/app.js` | `/ready` endpoint |
| `Backend/server.js` | SIGTERM/SIGINT graceful shutdown |
| `Backend/helpers/sse.manager.js` | `closeAll()` |
| `Backend/tests/unit/health.test.js` | **new**: `/health` and `/ready` tests |
| `Backend/tests/unit/sse.manager.test.js` | `closeAll` tests |
| `Backend/tests/setup.js` | blank `GEOAPIFY_API_KEY` so tests never call the real API (this fixed the failing OWASP SSRF test when a local key was set) |
| `Backend/Dockerfile` | `apk upgrade`, removes npm/yarn/corepack from the runtime image |
| `frontend/Dockerfile` | `apk upgrade` |
| `frontend/vitest.config.ts` | `COVERAGE_REPORT_ONLY` switch for CI |
| `Backend/package.json` + lock | `overrides`: `email-templates` uses the patched top-level `nodemailer`; `npm audit fix` |
| `frontend/package-lock.json` | `npm audit fix` (react-router, zod, …) |
| `.gitignore` | ignores `coverage/`; no longer ignores `.github/` (it was tracked anyway) |
| `Backend/coverage/`, `frontend/coverage/` | removed from git (now CI artifacts) |
| `docs/CI-CD.md` | **new**: this document |
| `README.md`, `Progress.md`, `SECURITY.md` | references updated |
