/**
 * Document file helpers: link -> disk path resolution, upload description and cleanup.
 */
const fs = require('fs');
const path = require('path');
const documentFiles = require('../../helpers/document-files');

const { UPLOADS_DIR, LEGACY_VERSIONS_DIR } = documentFiles;

describe('document-files helper', () => {
  const savedEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...savedEnv };
  });

  describe('resolveUploadPath', () => {
    it('maps absolute and relative upload links into uploads/', () => {
      expect(documentFiles.resolveUploadPath('https://api.example/uploads/file-abc.pdf')).toBe(
        path.join(UPLOADS_DIR, 'file-abc.pdf')
      );
      expect(documentFiles.resolveUploadPath('/uploads/file-abc.pdf')).toBe(path.join(UPLOADS_DIR, 'file-abc.pdf'));
    });

    it('maps legacy version links into uploads/versions/', () => {
      expect(documentFiles.resolveUploadPath('https://api.example/uploads/versions/doc-v1.pdf')).toBe(
        path.join(LEGACY_VERSIONS_DIR, 'doc-v1.pdf')
      );
    });

    it('never escapes the uploads directory', () => {
      ['/uploads/../../etc/passwd', 'https://x/uploads/%2e%2e/%2e%2e/app.js', '../app.js'].forEach((link) => {
        const resolved = documentFiles.resolveUploadPath(link);
        if (resolved) {
          expect(resolved.startsWith(UPLOADS_DIR + path.sep)).toBe(true);
        }
      });
    });

    it('returns null for empty or directory-only links', () => {
      expect(documentFiles.resolveUploadPath('')).toBeNull();
      expect(documentFiles.resolveUploadPath(null)).toBeNull();
      expect(documentFiles.resolveUploadPath('https://x/uploads/')).toBeNull();
    });
  });

  describe('describeUpload', () => {
    it('takes the extension from the stored name, not from what the browser sent', () => {
      process.env.FILE_BASE_URL = 'https://api.example/';
      expect(
        documentFiles.describeUpload({
          filename: 'file-abc.pdf',
          originalname: 'cv.exe',
          mimetype: 'application/pdf',
          size: 12,
        })
      ).toEqual({
        link: 'https://api.example/uploads/file-abc.pdf',
        extension: 'pdf',
        mimeType: 'application/pdf',
        size: '12',
        sizeBytes: 12,
      });
    });
  });

  it('removes files by link and ignores missing ones', () => {
    fs.mkdirSync(LEGACY_VERSIONS_DIR, { recursive: true });
    const name = `jest-${Date.now()}.pdf`;
    fs.writeFileSync(path.join(LEGACY_VERSIONS_DIR, name), 'old version');
    documentFiles.removeFiles([`/uploads/versions/${name}`, '/uploads/not-there.pdf', null]);
    expect(fs.existsSync(path.join(LEGACY_VERSIONS_DIR, name))).toBe(false);
  });
});
