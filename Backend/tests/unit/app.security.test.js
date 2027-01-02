/**
 * App-level wiring (real app.js): old document versions are never served statically.
 * No database is needed: these requests are answered before any repository call.
 */
const fs = require('fs');
const path = require('path');
const request = require('supertest');


process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://test:test@127.0.0.1:1/test';

const app = require('../../app');

const VERSIONS_DIR = path.join(__dirname, '..', '..', 'uploads', 'versions');
const LEGACY_FILE = `jest-doc-${Date.now()}-v1.pdf`;
const PUBLIC_FILE = `news-jest-${Date.now()}.pdf`;
const PRIVATE_FILE = `file-jest-${Date.now()}.pdf`;

describe('app security wiring', () => {
  beforeAll(() => {
    fs.mkdirSync(VERSIONS_DIR, { recursive: true });
    fs.writeFileSync(path.join(VERSIONS_DIR, LEGACY_FILE), '%PDF-1.4 old version');
    fs.writeFileSync(path.join(VERSIONS_DIR, '..', PUBLIC_FILE), '%PDF-1.4 current');
    fs.writeFileSync(path.join(VERSIONS_DIR, '..', PRIVATE_FILE), '%PDF-1.4 private');
  });

  afterAll(() => {
    fs.rmSync(path.join(VERSIONS_DIR, LEGACY_FILE), { force: true });
    fs.rmSync(path.join(VERSIONS_DIR, '..', PUBLIC_FILE), { force: true });
    fs.rmSync(path.join(VERSIONS_DIR, '..', PRIVATE_FILE), { force: true });
  });

  describe('legacy version files are not served statically', () => {
    it('still serves public uploads, with the sandbox headers', async () => {
      const res = await request(app).get(`/uploads/${PUBLIC_FILE}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-security-policy']).toContain('sandbox');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });

    it.each([`/uploads/${PRIVATE_FILE}`, `/uploads/x/..%2f${PRIVATE_FILE}`, `/uploads//%66ile${PRIVATE_FILE.slice(4)}`])(
      'GET %s needs a session',
      async (url) => {
        const res = await request(app).get(url);
        expect(res.status).toBe(401);
        expect(res.text).not.toContain('private');
      }
    );

    it.each([
      `/uploads/versions/${LEGACY_FILE}`,
      `/uploads/%76ersions/${LEGACY_FILE}`,
      `/uploads/VERSIONS/${LEGACY_FILE}`,
      `/uploads//versions/${LEGACY_FILE}`,
      `/uploads/./versions/${LEGACY_FILE}`,
      `/uploads/x/../versions/${LEGACY_FILE}`,
      `/uploads/x/%2e%2e/versions/${LEGACY_FILE}`,
    ])('GET %s -> 404', async (url) => {
      const res = await request(app).get(url);
      expect(res.status).toBe(404);
      expect(res.text).not.toContain('old version');
    });
  });
});
