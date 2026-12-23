import { Pool } from "@neondatabase/serverless";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set before running database migrations.");
}

const migrationDirectory = resolve("migrations/postgres");
const migrationFiles = (await readdir(migrationDirectory))
  .filter((name) => name.endsWith(".sql"))
  .sort();
const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();

try {
  await client.query(`
    CREATE TABLE IF NOT EXISTS app_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await client.query("SELECT name FROM app_migrations");
  const appliedMigrations = new Set(rows.map(({ name }) => name));

  for (const name of migrationFiles) {
    if (appliedMigrations.has(name)) {
      console.log(`Already applied: ${name}`);
      continue;
    }

    const sql = await readFile(resolve(migrationDirectory, name), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO app_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`Applied: ${name}`);
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Migration rollback failed.",
          rollbackError instanceof Error ? rollbackError.message : rollbackError,
        );
      }
      throw error;
    }
  }
} finally {
  client.release();
  await pool.end();
}
