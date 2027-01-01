const { announcementRepository } = require("../repositories");
const { runInBackground } = require("../utils/background");
const push = require("./push");
const sseManager = require("./sse.manager");

/**
 * Announce something to whole audiences: stored once per audience, then sent to open tabs and
 * to subscribed devices. The HTTP response must not wait for it, and a failure must not fail
 * the request that caused it.
 *
 * @param {Array<'student'|'company'>} audiences
 * @param {{ topic: string, title: string, message: string, type?: string, extra?: object,
 *   links?: Record<string, string> }} payload `links` is the page to open, per audience
 * @param {string} label used in logs
 * @returns {Promise<void>} resolves when every announcement has settled (for tests)
 */
const broadcastInBackground = (audiences, { links = {}, extra = {}, ...payload }, label) => {
  const tasks = audiences.map(async (audience) => {
    try {
      const row = await announcementRepository.publish({ audience, ...payload, extra: { ...extra, link: links[audience] } });
      sseManager.broadcastToType(audience, "notification", { id: row.id });
      await push.announce(row);
    } catch (err) {
      console.warn(`${label}: ${audience} announcement failed:`, err.message || err);
    }
  });
  return runInBackground(Promise.all(tasks).then(() => undefined));
};

module.exports = { broadcastInBackground };
