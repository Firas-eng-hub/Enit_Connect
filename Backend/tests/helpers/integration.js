/**
 * Integration tests: the real app and the real migrations on a real Postgres server.
 *
 * They run when TEST_DATABASE_URL points to a server where databases can be created (CI starts
 * one, see .github/workflows/ci.yml) and are skipped otherwise. Locally:
 *   docker run -d --rm -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:16
 *   TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres npx jest tests/integration
 *
 * Each test file gets its own empty database, dropped at the end.
 */
const { Client } = require("pg");
const { randomBytes } = require("crypto");

const serverUrl = process.env.TEST_DATABASE_URL;
const describeWithDb = serverUrl ? describe : describe.skip;

const onServer = async (sql) => {
  const client = new Client({ connectionString: serverUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
};

/** Call in beforeAll, before anything requires the db module. */
const startDatabase = async () => {
  const name = `enit_test_${randomBytes(6).toString("hex")}`;
  await onServer(`CREATE DATABASE ${name}`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.toString();

  const db = require("../../db");
  const { migrate } = require("../../db/migrate");
  await migrate();
  return {
    db,
    stop: async () => {
      await db.pool.end();
      await onServer(`DROP DATABASE ${name} WITH (FORCE)`);
    },
  };
};

const bearer = (id) => {
  const jwt = require("jsonwebtoken");
  const config = require("../../config/auth.config");
  return `Bearer ${jwt.sign({ id, email: "x@example.com" }, config.secret, { expiresIn: "1h" })}`;
};

/** Small factory for the accounts and offers the tests need. */
const buildSeed = (db) => {
  let counter = 0;
  const next = () => {
    counter += 1;
    return counter;
  };
  return {
    student: async (overrides = {}) => {
      const n = next();
      const data = {
        firstname: "Amine",
        lastname: `Student${n}`,
        email: `student${n}@example.com`,
        password: "x",
        type: "Student",
        status: "Active",
        ...overrides,
      };
      const keys = Object.keys(data);
      const result = await db.query(
        `INSERT INTO students (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`,
        Object.values(data)
      );
      return result.rows[0];
    },
    company: async (overrides = {}) => {
      const n = next();
      const data = { name: `Company ${n}`, email: `company${n}@example.com`, password: "x", ...overrides };
      const result = await db.query(
        `INSERT INTO companies (name, email, password, website, address, city, country, phone)
         VALUES ($1,$2,$3,'https://example.com','1 rue','Tunis','Tunisia','+21671000000') RETURNING *`,
        [data.name, data.email, data.password]
      );
      return result.rows[0];
    },
    offer: async (companyId, title = "Embedded software internship") => {
      const result = await db.query(
        `INSERT INTO offers (title, type, start_date, content, company_id, created_at)
         VALUES ($1,'PFE','2027-02-01','A long enough description',$2,now()) RETURNING *`,
        [title, companyId]
      );
      return result.rows[0];
    },
  };
};

module.exports = { describeWithDb, startDatabase, bearer, buildSeed };
