import assert from "node:assert/strict";
import test from "node:test";
import { translatePlaceholders } from "../src/lib/postgres.ts";
import { deleteReportWithAudit } from "../src/lib/report-deletion.ts";

function createEnv(result) {
  let query = "";
  let values = [];
  return {
    env: {
      DB: {
        prepare(statement) {
          query = statement;
          return {
            bind(...parameters) {
              values = parameters;
              return this;
            },
            async first() {
              return result;
            },
          };
        },
      },
    },
    get query() {
      return query;
    },
    get values() {
      return values;
    },
  };
}

test("report deletion removes linked outbox records and writes a minimal audit event", async () => {
  const database = createEnv({ entity_id: "report-1" });

  assert.equal(
    await deleteReportWithAudit(database.env, "report-1", "superadmin-1"),
    true,
  );
  assert.match(database.query, /DELETE FROM reports/);
  assert.match(database.query, /DELETE FROM email_outbox/);
  assert.match(database.query, /'report\.deleted'/);
  assert.match(database.query, /emailOutboxRowsRemoved/);
  assert.equal(translatePlaceholders(database.query).count, 4);
  assert.deepEqual(database.values.slice(0, 1), ["report-1"]);
  assert.equal(database.values[2], "superadmin-1");
  assert.doesNotMatch(database.query, /\b(details|title)\b/i);
});

test("report deletion returns false when no report is removed", async () => {
  const database = createEnv(null);

  assert.equal(
    await deleteReportWithAudit(database.env, "missing-report", "superadmin-1"),
    false,
  );
});
