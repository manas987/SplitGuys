import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const DIR = fileURLToPath(new URL("./migrations/", import.meta.url));
const LOCK = 7_301_918; // arbitrary app-wide advisory lock id

/**
 * Applies migrations/*.sql in name order, each in its own transaction. A session advisory lock
 * serializes concurrent migrators (overlapping deploys); needs a direct (unpooled) connection.
 */
export async function migrate(pool: pg.Pool): Promise<string[]> {
  const c = await pool.connect();
  try {
    await c.query("SELECT pg_advisory_lock($1)", [LOCK]);
    await c.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())",
    );
    const done = new Set(
      (await c.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
    );
    const applied: string[] = [];
    for (const name of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      try {
        await c.query("BEGIN");
        await c.query(readFileSync(DIR + name, "utf8"));
        await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await c.query("COMMIT");
        applied.push(name);
      } catch (e) {
        await c.query("ROLLBACK");
        throw new Error(`migration ${name} failed: ${(e as Error).message}`);
      }
    }
    return applied;
  } finally {
    await c.query("SELECT pg_advisory_unlock($1)", [LOCK]).catch(() => {});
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
