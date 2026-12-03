import pg from "pg";
import { env } from "../env";

// No types.setTypeParser for int8/numeric: bigint columns and SUM() arrive as strings → BigInt(...).
export type Db = pg.Pool | pg.PoolClient;

const g = globalThis as { __swPool?: pg.Pool };

/** One pool per process, cached on globalThis so Next HMR doesn't leak pools. */
export function pool(): pg.Pool {
  return (g.__swPool ??= new pg.Pool({ connectionString: env().DATABASE_URL }));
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
