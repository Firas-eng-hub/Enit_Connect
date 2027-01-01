const { parseJson } = require("./validation");
const { isFinalYear } = require("./account-type");

// What an announcement is about. People can switch each topic off.
const OFFER_TYPES = ["PFA", "PFE", "Intership", "Job"];
const offerTopic = (type) => `offer:${type}`;
const TOPICS = {
  student: [...OFFER_TYPES.map(offerTopic), "news"],
  company: ["news"],
  admin: [],
};
const ALL_TOPICS = TOPICS.student;

/** Before somebody chooses: alumni hear about jobs, students about internships and projects. */
const defaultMuted = (userType, account) => {
  if (userType !== "student") return [];
  if (account?.type === "Alumni") return ["PFA", "PFE", "Intership"].map(offerTopic);
  return isFinalYear(account?.promotion) ? [] : [offerTopic("Job")];
};

const storedPreferences = (extra) => parseJson(extra, {})?.preferences?.notifications || {};

const mutedTopics = (userType, account) => {
  const { muted } = storedPreferences(account?.extra);
  return Array.isArray(muted) ? muted : defaultMuted(userType, account);
};

/** The choices as the settings page shows them. */
const readPreferences = (userType, account) => {
  const stored = storedPreferences(account?.extra);
  return {
    emailNotifications: stored.emailNotifications !== false,
    pushNotifications: stored.pushNotifications !== false,
    topics: TOPICS[userType] || [],
    muted: mutedTopics(userType, account),
  };
};

/** Only explicit choices are stored, so the defaults can follow a student who becomes an alum. */
const mergePreferences = (extraValue, patch) => {
  const extra = parseJson(extraValue, {}) || {};
  return {
    ...extra,
    preferences: {
      ...(extra.preferences || {}),
      notifications: { ...storedPreferences(extra), ...patch },
    },
  };
};

module.exports = { ALL_TOPICS, mergePreferences, mutedTopics, offerTopic, readPreferences };
