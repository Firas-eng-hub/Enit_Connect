# Security Policy

## 🔒 Security Measures Implemented

### 1. Authentication & Authorization
- ✅ Access tokens last 24 hours, refresh tokens 7 days. A refresh token is replaced on every use and
      stored only as a hash; using a replaced one ends every session of that account
- ✅ Every session has an id. Signing out ends it on the server (`revoked_sessions`), so a copied
      token stops working too. Each request also checks that the account is still active
- ✅ Bcrypt password hashing (10 rounds). A wrong address takes as long as a wrong password
- ✅ Admins also enter a 6-digit code sent to their email (`controllers/adminSession.controller.js`):
      works once, 5 guesses, 20 codes a day. `ADMIN_LOGIN_CODE=off` switches it off; without
      `EMAIL_USER`/`EMAIL_PASS` it can't be sent and admins sign in with the password only
- ✅ What admins change, and their sign-ins, are logged without the values in `admin_audit_logs`
      (kept for a year). Reading somebody's mailbox is logged in `mail_audit_logs`
- ✅ Role-based access control (Student, Company, Admin), read from the database, not the token
- ✅ Companies that register themselves wait for an admin's approval (status `Review`) before they can
      sign in or be seen. Confirming the email, a password reset or an admin edit doesn't skip it
- ✅ Registration, sign-in, confirmation and new codes don't tell whether an address has an account
      (the owner of a known address gets an email instead)
- ✅ Password reset by emailed 6-digit code (`Backend/controllers/password.controller.js`):
      stored as an HMAC keyed by the server secret, valid once and for a few minutes,
      5 guesses per code (counted before comparing), one code per minute and 10 per day per account.
      Asking for a code gives the same answer whether or not the account exists
- ✅ Changing a password ends every session: refresh tokens are deleted, and access tokens
      issued before the change are refused (`password_changed_at`)
- ✅ Changing it from Settings needs the current password (10 tries per account per 15 minutes),
      keeps only the session that made the change, and sends the owner an email
- ✅ `/api/cron/daily` answers only to `CRON_SECRET`; without that variable it doesn't exist (404)
- ✅ Applications and mentoring conversations are readable only by their two parties;
      anyone else gets a 404
- ✅ The programs section can be written by one account only, set by `PROGRAM_EDITOR_EMAIL`
      (unset = nobody). Every `/api/programs/manage` request compares it with the verified account
      in the database, not with the token (`middlewares/programEditor.js`). Its rich text is stored
      as JSON rebuilt from an allowlist (`utils/rich-content.js`) and rendered without HTML strings

### 2. Rate Limiting
- ✅ General API rate limit per 15 minutes: 400 requests per signed-in account, 100 per IP for everyone else
- ✅ Sign-in: 5 failed attempts per 15 minutes, 3 for admins, and 15 admin codes
- ✅ Registration: 3 per address and 60 per IP an hour. New confirmation codes: one a minute and 5 an hour per address
- ✅ Password reset: 5 code requests and 10 code entries per account and IP per 15 minutes
- ✅ Publishing offers: 10 an hour per company
- ✅ Mentoring: 10 requests per hour and 60 messages per 15 minutes per person
- ✅ nginx sets `X-Forwarded-For` to the real address instead of appending to what the client sent, so
      nobody can fake an address to get around these limits

### 3. Input Validation & Sanitization
- ✅ SQL injection protection: all queries are parameterized (`pg` bound params);
      dynamic column names resolve through own-property allowlists (`pickAllowed`)
- ✅ Schema validation with Joi (>= 17.13.8, which fixes `__proto__` promotion),
      plus an explicit `Object.setPrototypeOf` guard against prototype injection
- ✅ HTTP Parameter Pollution prevention (hpp, mounted AFTER the body parsers so
      request bodies are actually protected)
- ✅ Request body size limits (10MB max)
- ✅ Email validation on signup

### 4. Security Headers & Cross-Origin
- ✅ Helmet.js for secure HTTP headers (`nosniff`, frame options, no `X-Powered-By`)
- ✅ CORS configuration with origin restrictions
- ✅ CSRF Origin/Referer guard on all state-changing methods (required because
      production runs `COOKIE_SAMESITE=none`; CORS alone does not stop a
      cross-site "simple" POST from executing)
- ✅ Content Security Policy: `default-src 'none'` on the API, `script-src 'self'` on the site (nginx)

### 5. Data Protection
- ✅ Uploaded files are checked on every download (`middlewares/uploadAccess.js`): a document opens only
      for its owner, the company it was sent to, the people it was mailed to and admins. Profile pictures,
      logos, news and program files are public. Private files are never cached
- ✅ Deleting an account also deletes its files, sessions, mailbox and contact details. A company keeps
      the name and the text of an application (`helpers/account-removal.js`)
- ✅ Email addresses are shown to admins only. Others find people by name, with at least 2 letters
- ✅ Only the city and country of a student go to the geocoding service, never the address
- ✅ Student documents are scanned for viruses when `CLAMAV_HOST` (or `DOC_AV_SCAN_URL`) is set, and can't
      be sent before the scanner answered. Off by default: see the `antivirus` profile in `deploy/docker-compose.yml`
- ✅ Secrets come from environment variables; `.env` files are not in git

### 6. CI/CD & Supply Chain
- CI blocks images on `npm audit --audit-level=high` (production deps) and on Trivy HIGH/CRITICAL findings with a fix; accepted exceptions live in `.trivyignore`
- The backend runtime image contains no package managers (npm/yarn/corepack removed)
- Deploys run on a self-hosted runner only for CI-passed pushes to `main` of this repository (never PRs or forks), behind the `production` environment's required reviewer
- Dependabot opens weekly dependency, base-image and Actions updates
- Details: `docs/CI-CD.md`

## 🚨 Security Best Practices

### Environment Variables
**CRITICAL:** Never commit `.env` files to git!

Generate strong JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Production Checklist
- [ ] Change all default credentials
- [ ] Use strong JWT_SECRET (64+ characters, random)
- [ ] Restrict PostgreSQL network access and enforce TLS
- [ ] Use HTTPS only (no HTTP)
- [ ] Set NODE_ENV=production
- [ ] Configure proper CORS origins (no wildcards)
- [ ] Enable PostgreSQL encryption at rest
- [ ] Set up regular database backups
- [ ] Monitor rate limit violations
- [ ] Implement logging and alerting

### Gmail App Password Setup
1. Enable 2-Factor Authentication on Gmail
2. Go to: https://myaccount.google.com/apppasswords
3. Generate app-specific password
4. Use this in EMAIL_PASS (not your regular password)

## 📋 Audit History

A full security audit (OWASP Top 10 2021) is recorded in
[SECURITY_AUDIT.md](./SECURITY_AUDIT.md). Its findings are enforced as
executable regression tests in `Backend/tests/security/owasp.test.js` -- run
them with `npm test` before every release.

## 🔍 Vulnerability Reporting

If you discover a security vulnerability, please email:
**security@tic-enit.tn** (or repository owner)

Please include:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

**Do NOT open public GitHub issues for security vulnerabilities.**

## 📋 Security Updates

### Security review (Jan 2027)
- ✅ Server-side sign-out, hashed refresh tokens, emailed codes for admins, admin log
- ✅ Approval of new companies, limits on offers, registrations and codes
- ✅ Permission checks on uploaded files, full account deletion, hidden email addresses
- ✅ Drafts and news for companies are no longer visible to visitors
- ✅ Regression tests: `Backend/tests/integration/{sessions,signup,privacy}.test.js`

### Security Audit Remediation (Sep 2026)
- ✅ Fixed broken access control in `isCompany` (authorizes the caller, not `?id=`)
- ✅ Removed IDOR in company update and added offer ownership checks
- ✅ Authenticated the student directory and removed PII from listings
- ✅ Closed Joi `__proto__` prototype injection (17.13.8 + explicit guard)
- ✅ Added CSRF Origin guard; moved `hpp()` below the body parsers
- ✅ Stopped leaking driver error messages (110 handlers)
- ✅ Added 60 OWASP Top 10 regression tests

### Recent Security Improvements (Dec 2025)
- ✅ Added helmet.js for security headers
- ✅ Implemented rate limiting on all endpoints
- ✅ Fixed JWT expiration (was 114 years, now 24 hours)
- ✅ Added SQL injection protection (parameterized queries)
- ✅ Centralized error handling
- ✅ Input sanitization middleware
- ✅ **Implemented refresh token mechanism** (7-day expiry)
- ✅ Added logout endpoint to invalidate tokens

### Known Limitations
- ⚠️ The nginx config in this repository listens on port 80 only. Until HTTPS is added in front of it,
      passwords and sessions travel unencrypted on the network
- ⚠️ Rate limits are counted in memory, so on Vercel each instance has its own
- ⚠️ Virus scanning is off until a scanner is configured

## 📚 Security Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [Express.js Security Best Practices](https://expressjs.com/en/advanced/best-practice-security.html)
- [PostgreSQL Security](https://www.postgresql.org/docs/current/security.html)

---

**Last Updated:** January 2, 2027
