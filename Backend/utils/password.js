const bcrypt = require("bcrypt");

// A well-formed bcrypt hash of a discarded random value. Compared against when no account
// matches, so an unknown email takes as long as a known one.
const DUMMY_PASSWORD_HASH = "$2b$10$T5kVuZGqo8hrqAziZa3pcOwGlBpsxO4M63pWnEeiDkEggG2vtF.xi";

/** Always runs one bcrypt comparison, whether or not `account` exists. */
const passwordMatches = async (password, account) => {
  const hash = String(account?.password || "").startsWith("$2") ? account.password : DUMMY_PASSWORD_HASH;
  const same = await bcrypt.compare(String(password || ""), hash).catch(() => false);
  return same && hash !== DUMMY_PASSWORD_HASH;
};

module.exports = { passwordMatches };
