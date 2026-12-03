import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type pg from "pg";

const DIR = fileURLToPath(new URL("./migrations/", import.meta.url));

/** Applies migrations/*.sql in name order, each in its own transaction. */
// ponytail: no advisory lock; run one migrator at a time.
export async function migrate(pool: pg.Pool): Promise<string[]> {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())",
  );
  const done = new Set(
    (
      await pool.query<{ name: string }>("SELECT name FROM schema_migrations")
    ).rows.map((r) => r.name),
  );
  const applied: string[] = [];
  for (const name of readdirSync(DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (done.has(name)) continue;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(readFileSync(DIR + name, "utf8"));
      await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await c.query("COMMIT");
      applied.push(name);
    } catch (e) {
      await c.query("ROLLBACK");
      throw new Error(`migration ${name} failed: ${(e as Error).message}`);
    } finally {
      c.release();
    }
  }
  return applied;
}

if (import.meta.main) {
  const { pool } = await import("./client");
  const applied = await migrate(pool());
  console.log(applied.length ? `applied: ${applied.join(", ")}` : "up to date");
  await pool().end();
}
