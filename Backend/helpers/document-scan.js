// Optional virus scan of student uploads: ClamAV (env CLAMAV_HOST) or an HTTP service
// (env DOC_AV_SCAN_URL). Until the scanner answers, the document is quarantined: it can't be
// attached to a message or an application.
const fs = require("fs");
const { documentRepository } = require("../repositories");
const { runInBackground } = require("../utils/background");
const { scanFile } = require("./clamav");
const documentFiles = require("./document-files");

const isConfigured = () => Boolean(process.env.CLAMAV_HOST || process.env.DOC_AV_SCAN_URL);

const initialScanState = () =>
  isConfigured() ? { scanStatus: "pending", quarantined: true } : { scanStatus: "skipped", quarantined: false };

/** Resolves to the service's own status ("clean" means clean); rejects when it can't be reached. */
const askService = async ({ documentId, filePath, mimeType, sizeBytes }) => {
  const response = await fetch(process.env.DOC_AV_SCAN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, path: filePath, mimeType, sizeBytes }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Scanner returned ${response.status}`);
  const payload = await response.json().catch(() => ({}));
  if (payload?.error) throw new Error(String(payload.error));
  return typeof payload?.status === "string" ? payload.status : "clean";
};

const scan = async (upload) => {
  let scanStatus;
  let scanError = null;
  try {
    scanStatus = process.env.CLAMAV_HOST ? await scanFile(upload.filePath) : await askService(upload);
  } catch (err) {
    scanStatus = "failed";
    scanError = String(err.message || "Scan failed").slice(0, 500);
  }
  if (scanStatus === "infected") console.warn(`[SECURITY] Virus found in document ${upload.documentId}.`);
  await documentRepository.updateScanStatus(upload.documentId, {
    link: upload.link,
    scanStatus,
    scanError,
    scanCheckedAt: new Date(),
    quarantined: scanStatus !== "clean",
  });
};

/** Scan in the background; does nothing when no scanner is configured. */
const startScan = (upload) => {
  if (!isConfigured()) return;
  runInBackground(scan(upload).catch((err) => console.error("Document scan failed:", err)));
};

/** Files the scanner never answered about, for example because it was still starting. */
const scanAgain = async () => {
  if (!isConfigured()) return 0;
  const waiting = await documentRepository.listUnscanned();
  for (const document of waiting) {
    const filePath = documentFiles.resolveUploadPath(document.link);
    // eslint-disable-next-line no-continue
    if (!filePath || !fs.existsSync(filePath)) continue;
    // eslint-disable-next-line no-await-in-loop
    await scan({
      documentId: document.id,
      link: document.link,
      filePath,
      mimeType: document.mime_type,
      sizeBytes: Number(document.size_bytes || 0),
    });
  }
  return waiting.length;
};

module.exports = { initialScanState, scanAgain, startScan };
