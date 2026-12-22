import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const DIR = fileURLToPath(new URL("./migrations/", import.meta.url));
const LOCK = 7_301_918; // arbitrary app-wide advisory lock id

/** BEGIN + transaction-scoped advisory lock: serializes concurrent migrators, and works through pgbouncer. */
async function locked<T>(c: pg.PoolClient, fn: () => Promise<T>): Promise<T> {
  await c.query("BEGIN");
  try {
    await c.query("SELECT pg_advisory_xact_lock($1)", [LOCK]);
    // Fail the deploy fast rather than queue every app query behind an ALTER waiting on a busy table.
    await c.query("SET LOCAL lock_timeout = '10s'");
    const out = await fn();
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  }
}

/**
 * Applies migrations/*.sql in name order, each in its own locked transaction that re-checks
 * schema_migrations, so overlapping deploys apply every file exactly once.
 * Rules: migrations are expand-only (the previous deploy keeps running against the new schema during the
 * build, and on instant rollback); never edit an applied file; no CREATE INDEX CONCURRENTLY (runs in a tx).
 */
export async function migrate(pool: pg.Pool): Promise<string[]> {
  const c = await pool.connect();
  try {
    await locked(c, () =>
      c.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())"),
    );
    const applied: string[] = [];
    for (const name of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) {
      const did = await locked(c, async () => {
        if ((await c.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name])).rowCount) return false;
        await c.query(readFileSync(DIR + name, "utf8"));
        await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        return true;
      }).catch((e: Error) => {
        throw new Error(`migration ${name} failed: ${e.message}`);
      });
      if (did) applied.push(name);
    }
    return applied;
  } finally {
    c.release();
  }
}

if (import.meta.main) {
  const { env } = await import("../env");
  const { poolConfig } = await import("./client");
  const e = env();
  const p = new pg.Pool(poolConfig(e.DATABASE_URL_UNPOOLED || e.DATABASE_URL, 1));
  const applied = await migrate(p);
  console.log(applied.length ? `applied: ${applied.join(", ")}` : "up to date");
  await p.end();
}
