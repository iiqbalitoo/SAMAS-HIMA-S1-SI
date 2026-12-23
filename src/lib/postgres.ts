import { Pool } from "@neondatabase/serverless";
import type {
  AppDatabase,
  DatabasePreparedStatement,
  DatabaseResult,
} from "./types";

interface PgQueryResult<T> {
  rows: T[];
  rowCount: number | null;
}

interface PgExecutor {
  query<T = Record<string, unknown>>(
    query: string,
    values?: unknown[],
  ): Promise<PgQueryResult<T>>;
}

interface PgClient extends PgExecutor {
  release(error?: Error | boolean): void;
}

interface PgPool extends PgExecutor {
  connect(): Promise<PgClient>;
}

const pools = new Map<string, Pool>();

export function getPostgresPool(connectionString: string): Pool {
  const existing = pools.get(connectionString);
  if (existing) return existing;

  const pool = new Pool({
    connectionString,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });
  pool.on("error", (error: Error) => {
    console.error("Unexpected idle PostgreSQL client error.", {
      reason: error.message,
    });
  });
  pools.set(connectionString, pool);
  return pool;
}

export class PostgresPreparedStatement implements DatabasePreparedStatement {
  private readonly pool: PgPool;
  private readonly query: string;
  private readonly values: unknown[];

  constructor(
    pool: PgPool,
    query: string,
    values: unknown[] = [],
  ) {
    this.pool = pool;
    this.query = query;
    this.values = values;
  }

  bind(...values: unknown[]): PostgresPreparedStatement {
    return new PostgresPreparedStatement(this.pool, this.query, values);
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const result = await this.execute<T>();
    return result.rows[0] ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<DatabaseResult<T>> {
    const result = await this.execute<T>();
    return {
      results: result.rows,
      success: true,
      meta: { changes: result.rowCount ?? 0 },
    };
  }

  async run(): Promise<DatabaseResult> {
    const result = await this.execute();
    return {
      results: [],
      success: true,
      meta: { changes: result.rowCount ?? 0 },
    };
  }

  async execute<T = Record<string, unknown>>(
    executor: PgExecutor = this.pool,
  ): Promise<PgQueryResult<T>> {
    const translated = translatePlaceholders(this.query);
    if (translated.count !== this.values.length) {
      throw new Error(
        `SQL parameter count mismatch: expected ${translated.count}, received ${this.values.length}.`,
      );
    }

    return executor.query<T>(translated.query, this.values);
  }
}

export class PostgresDatabase implements AppDatabase {
  private readonly pool: PgPool;

  constructor(pool: PgPool) {
    this.pool = pool;
  }

  prepare(query: string): PostgresPreparedStatement {
    return new PostgresPreparedStatement(this.pool, query);
  }

  async batch(
    statements: DatabasePreparedStatement[],
  ): Promise<DatabaseResult[]> {
    if (statements.length === 0) return [];

    const client = await this.pool.connect();
    let releaseError: Error | undefined;

    try {
      await client.query("BEGIN");
      const results: DatabaseResult[] = [];

      for (const statement of statements) {
        if (!(statement instanceof PostgresPreparedStatement)) {
          throw new TypeError("Batch statements must use the PostgreSQL adapter.");
        }
        const result = await statement.execute(client);
        results.push({
          results: [],
          success: true,
          meta: { changes: result.rowCount ?? 0 },
        });
      }

      await client.query("COMMIT");
      return results;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        releaseError =
          rollbackError instanceof Error
            ? rollbackError
            : new Error("PostgreSQL transaction rollback failed.");
        console.error("PostgreSQL transaction rollback failed.", {
          reason: releaseError.message,
        });
      }
      throw error;
    } finally {
      client.release(releaseError);
    }
  }
}

export function createDatabase(connectionString: string): AppDatabase {
  return new PostgresDatabase(getPostgresPool(connectionString));
}

export function translatePlaceholders(query: string): {
  query: string;
  count: number;
} {
  let translated = "";
  let count = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let index = 0; index < query.length; index += 1) {
    const character = query[index];
    const nextCharacter = query[index + 1];

    if (character === "'" && !inDoubleQuote) {
      translated += character;
      if (inSingleQuote && nextCharacter === "'") {
        translated += nextCharacter;
        index += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (character === '"' && !inSingleQuote) {
      translated += character;
      if (inDoubleQuote && nextCharacter === '"') {
        translated += nextCharacter;
        index += 1;
      } else {
        inDoubleQuote = !inDoubleQuote;
      }
      continue;
    }

    if (character === "?" && !inSingleQuote && !inDoubleQuote) {
      count += 1;
      translated += `$${count}`;
      continue;
    }

    translated += character;
  }

  return { query: translated, count };
}
