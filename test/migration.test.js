import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const migration = readFileSync(
  new URL("../migrations/cloudflare/0001_initial.sql", import.meta.url),
  "utf8",
);

test("legacy D1 migration is repeatable and enforces report constraints", () => {
  const db = new DatabaseSync(":memory:");

  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(migration);
    db.exec(migration);

    const categories = db
      .prepare("SELECT id FROM report_categories ORDER BY sort_order")
      .all()
      .map((row) => row.id);
    assert.deepEqual(categories, [
      "aspirasi",
      "akademik",
      "layanan",
      "kekerasan",
      "lainnya",
    ]);

    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO reports
              (id, category_id, title, details, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run("invalid-report", "aspirasi", "No", "A sufficiently long report detail.", "now", "now"),
      /CHECK constraint failed/,
    );
  } finally {
    db.close();
  }
});
