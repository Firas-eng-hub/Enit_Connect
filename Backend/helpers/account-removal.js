const { accountRemovalRepository, revokedSessionRepository } = require("../repositories");
const documentFiles = require("./document-files");

/** Delete a student or company with their files, messages and sessions. False when there is none. */
const removeAccount = async (type, id, options) => {
  const removed = await accountRemovalRepository.remove(type, id, options);
  if (!removed) return false;
  documentFiles.removeFiles(removed.files);
  await revokedSessionRepository.revoke(removed.sessions);
  return true;
};

module.exports = { removeAccount };
