// Optional antivirus scan of student uploads (env DOC_AV_SCAN_URL). Until the scanner answers, the
// document is quarantined: it can't be attached to a message or an application.
const { documentRepository } = require("../repositories");

const initialScanState = () =>
  process.env.DOC_AV_SCAN_URL
    ? { scanStatus: "pending", quarantined: true }
    : { scanStatus: "skipped", quarantined: false };

const scan = async ({ documentId, link, filePath, mimeType, sizeBytes }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let scanStatus;
  let scanError = null;
  try {
    const response = await fetch(process.env.DOC_AV_SCAN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, path: filePath, mimeType, sizeBytes }),
      signal: controller.signal,
    });
    scanStatus = response.ok ? "clean" : "failed";
    if (response.ok) {
      const payload = await response.json().catch(() => ({}));
      if (typeof payload?.status === "string") scanStatus = payload.status;
      if (payload?.error) scanError = String(payload.error);
    } else {
      scanError = `Scanner returned ${response.status}`;
    }
  } catch (err) {
    scanStatus = "failed";
    scanError = err.message || "Scan failed";
  } finally {
    clearTimeout(timeout);
  }
  await documentRepository.updateScanStatus(documentId, {
    link,
    scanStatus,
    scanError,
    scanCheckedAt: new Date(),
    quarantined: scanStatus !== "clean",
  });
};

/** Scan in the background; does nothing when no scanner is configured. */
const startScan = (upload) => {
  if (!process.env.DOC_AV_SCAN_URL) return;
  process.nextTick(() => scan(upload).catch((err) => console.error("Document scan failed:", err)));
};

module.exports = { initialScanState, startScan };
