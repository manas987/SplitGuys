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
  // Fail fast (500) instead of hanging to the function timeout when the pool is exhausted or Neon won't wake.
  return { connectionString: url, max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, ssl };
}

/** A socket the server closed while this instance was frozen (Vercel) or idle: the query never ran. A connect timeout
 *  isn't: the DB is unreachable, and a retry would only double the wait (hunt #84). */
const isDead = (e: unknown) => {
  const m = `${(e as Error)?.message} ${(e as { code?: string })?.code}`;
  return /Connection terminated|connection error|ECONNRESET|EPIPE/i.test(m) && !/timeout/i.test(m);
};

/** Runs fn again once if it failed on a dead pooled connection (pg drops that client, so the retry gets a fresh one). */
export const retryDead = <T>(fn: () => Promise<T>): Promise<T> => fn().catch((e) => (isDead(e) ? fn() : Promise.reject(e)));

/** A plain SELECT (or WITH … SELECT with no writes): safe to send twice. Writes are never re-sent: the first may have landed. */
export function isReadOnly(q: unknown): boolean {
  const sql = (typeof q === "string" ? q : (q as { text?: string })?.text ?? "").trim();
  return /^(select|with)\b/i.test(sql) && !/\b(insert|update|delete|merge|truncate|alter|drop|create)\b|;\s*\S/i.test(sql);
}

/** One pool per process, cached on globalThis so Next HMR doesn't leak pools. */
export function pool(): pg.Pool {
  if (g.__swPool) return g.__swPool;
  const e = env();
  const p = new pg.Pool(poolConfig(e.DATABASE_URL, e.PG_POOL_MAX));
  // An idle client dying emits 'error' on the pool; unhandled, that crashes the process.
  p.on("error", (err) => console.warn("[db] idle client error:", err.message));
  const query = p.query.bind(p) as (...a: unknown[]) => Promise<unknown>;
  p.query = ((...a: unknown[]) => (isReadOnly(a[0]) ? retryDead(() => query(...a)) : query(...a))) as typeof p.query;
  return (g.__swPool = p);
}

/** Callbacks waiting for their transaction's COMMIT, keyed by the transaction's client. */
const onCommit = new WeakMap<object, (() => void)[]>();

/** Runs fn once db's transaction commits (dropped on rollback); outside withTx, runs now. */
export function afterCommit(db: Db, fn: () => void): void {
  const q = onCommit.get(db);
  if (q) q.push(fn);
  else fn();
}

/** Runs fn in a transaction. Deferred constraint triggers fire at COMMIT, so their errors reject here. */
export async function withTx<T>(
  fn: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  // BEGIN on a dead client fails before anything ran: take a fresh client and start again.
  const c = await retryDead(async () => {
    const c = await pool().connect();
    try {
      await c.query("BEGIN");
      return c;
    } catch (e) {
      c.release(e as Error);
      throw e;
    }
  });
  const committed: (() => void)[] = [];
  onCommit.set(c, committed);
  let result: T;
  try {
    result = await fn(c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    onCommit.delete(c);
    c.release();
  }
  // Committed: a failing callback (a ping, a mail) must not turn the saved write into an error the client retries.
  for (const f of committed) {
    try {
      f();
    } catch (e) {
      console.warn("after-commit callback failed", e);
    }
  }
  return result;
}
