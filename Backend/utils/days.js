const TIME_ZONE = "Africa/Tunis";

/** The day in Tunisia as "YYYY-MM-DD", `plus` days from now. Compares as text with stored days. */
const tunisDay = (plus = 0, now = new Date()) =>
  new Date(now.getTime() + plus * 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

const tunisHour = (now = new Date()) =>
  Number(now.toLocaleString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hour12: false }));

/** "14/01, 10:00": digits only, so it reads the same in every language of the app. */
const shortTime = (value) =>
  new Date(value).toLocaleString("en-GB", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

module.exports = { shortTime, tunisDay, tunisHour };
