import pg from "pg";
import { env } from "../env";

// No types.setTypeParser for int8/numeric: bigint columns and SUM() arrive as strings → BigInt(...).
export type Db = pg.Pool | pg.PoolClient;

const g = globalThis as { __swPool?: pg.Pool };

const LOCAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Serverless-friendly: a few connections per instance (use Neon's POOLED URL so many instances
 * share pgbouncer), short idle timeout. TLS for remote hosts; sslmode in the URL still wins.
 */
export function poolConfig(url: string, max: number): pg.PoolConfig {
  const u = new URL(url);
  const ssl = u.searchParams.get("sslmode") === "require" || !LOCAL.has(u.hostname) ? true : undefined;
  return { connectionString: url, max, idleTimeoutMillis: 10_000, ssl };
}

/** One pool per process, cached on globalThis so Next HMR doesn't leak pools. */
export function pool(): pg.Pool {
  const e = env();
  return (g.__swPool ??= new pg.Pool(poolConfig(e.DATABASE_URL, e.PG_POOL_MAX)));
}

/** Runs fn in a transaction. Deferred constraint triggers fire at COMMIT, so their errors reject here. */
export async function withTx<T>(
  fn: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
