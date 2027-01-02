/**
 * Files and details of students who deleted their account before that also removed their files.
 *
 *   node scripts/purge-deleted-accounts.js           lists what would be deleted
 *   node scripts/purge-deleted-accounts.js --apply   deletes it
 */
require("dotenv").config();
const db = require("../db");
const { removeAccount } = require("../helpers/account-removal");
const { accountRemovalRepository } = require("../repositories");

const run = async () => {
  const apply = process.argv.includes("--apply");
  const leftovers = await accountRemovalRepository.listLeftovers();
  for (const { id, files } of leftovers) {
    console.log(`${apply ? "Deleting" : "Would delete"} ${files} file(s) of deleted student ${id}`);
    // eslint-disable-next-line no-await-in-loop
    if (apply) await removeAccount("student", id, { leftovers: true });
  }
  console.log(`${leftovers.length} deleted account(s) with files.${apply || !leftovers.length ? "" : " Run again with --apply to delete them."}`);
};

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
