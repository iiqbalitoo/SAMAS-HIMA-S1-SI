import assert from "node:assert/strict";
import test from "node:test";
import {
  PostgresDatabase,
  translatePlaceholders,
} from "../src/lib/postgres.ts";

test("PostgreSQL placeholders ignore question marks inside quoted SQL text", () => {
  assert.deepEqual(
    translatePlaceholders(
      `SELECT '?' AS literal, "odd?name" FROM "user" WHERE id = ? AND note = 'it''s ?'`,
    ),
    {
      query:
        `SELECT '?' AS literal, "odd?name" FROM "user" WHERE id = $1 AND note = 'it''s ?'`,
      count: 1,
    },
  );
});

test("database batches execute atomically in order", async () => {
  const calls = [];
  const client = {
    async query(query, values) {
      calls.push({ query, values });
      return { rows: [], rowCount: 1 };
    },
    release() {
      calls.push({ query: "RELEASE" });
    },
  };
  const pool = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      return client;
    },
  };
  const database = new PostgresDatabase(pool);

  await database.batch([
    database.prepare("INSERT INTO reports (id) VALUES (?)").bind("r-1"),
    database.prepare("UPDATE reports SET status = ? WHERE id = ?").bind("baru", "r-1"),
  ]);

  assert.deepEqual(calls.map(({ query }) => query), [
    "BEGIN",
    "INSERT INTO reports (id) VALUES ($1)",
    "UPDATE reports SET status = $1 WHERE id = $2",
    "COMMIT",
    "RELEASE",
  ]);
});

test("database batches roll back and rethrow failed statements", async () => {
  const calls = [];
  const failure = new Error("query failed");
  const client = {
    async query(query) {
      calls.push(query);
      if (query.startsWith("INSERT")) throw failure;
      return { rows: [], rowCount: 0 };
    },
    release() {
      calls.push("RELEASE");
    },
  };
  const pool = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      return client;
    },
  };
  const database = new PostgresDatabase(pool);

  await assert.rejects(
    database.batch([database.prepare("INSERT INTO reports (id) VALUES (?)").bind("r-1")]),
    failure,
  );
  assert.deepEqual(calls, ["BEGIN", "INSERT INTO reports (id) VALUES ($1)", "ROLLBACK", "RELEASE"]);
});
