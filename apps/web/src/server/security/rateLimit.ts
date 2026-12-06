// Fixed-window counters in Postgres (rate_limits) so every serverless instance shares them.
// Times come from the app clock (instances are NTP-synced; tests can fake it).
import { type Db, pool } from "../db/client";

let nextSweep = 0;

/** Deletes expired rows, at most once a minute per instance, so attacker-chosen keys can't pile up. */
async function sweep(db: Db, now: Date) {
  if (now.getTime() < nextSweep) return;
  nextSweep = now.getTime() + 60_000;
  await db.query("DELETE FROM rate_limits WHERE reset_at <= $1", [now]);
}

/**
 * One atomic upsert: starts a new window if the old one ended, else adds 1 up to `cap`
 * (so blocked calls never grow the count or extend the window). Returns the new count.
 */
async function hit(db: Db, key: string, windowMs: number, cap: number) {
  const now = new Date();
  await sweep(db, now);
  const { rows } = await db.query<{ count: number; reset_at: Date }>(
    `INSERT INTO rate_limits AS r (key, reset_at, count) VALUES ($1, $2, 1)
     ON CONFLICT (key) DO UPDATE SET
       reset_at = CASE WHEN r.reset_at <= $3 THEN EXCLUDED.reset_at ELSE r.reset_at END,
       count    = CASE WHEN r.reset_at <= $3 THEN 1 ELSE LEAST(r.count + 1, $4) END
     RETURNING count, reset_at`,
    [key, new Date(now.getTime() + windowMs), now, cap],
  );
  return { count: rows[0]!.count, retryAfterSec: Math.ceil((rows[0]!.reset_at.getTime() - now.getTime()) / 1000) };
}

/** Counts one call against `key`; ok=false once `limit` calls happened in the window. */
export async function rateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
  db: Db = pool(),
): Promise<{ ok: boolean; retryAfterSec: number }> {
  const r = await hit(db, key, windowMs, limit + 1);
  return r.count <= limit ? { ok: true, retryAfterSec: 0 } : { ok: false, retryAfterSec: r.retryAfterSec };
}

/** Counts an event (no cap), e.g. a failed login. */
export async function bump(key: string, windowMs: number, db: Db = pool()): Promise<void> {
  await hit(db, key, windowMs, 1_000_000_000);
}

/** Current count in a live window, without counting; null when there's none. */
export async function peek(key: string, db: Db = pool()): Promise<{ count: number; retryAfterSec: number } | null> {
  const now = new Date();
  const { rows } = await db.query<{ count: number; reset_at: Date }>(
    "SELECT count, reset_at FROM rate_limits WHERE key = $1 AND reset_at > $2",
    [key, now],
  );
  const r = rows[0];
  return r ? { count: r.count, retryAfterSec: Math.ceil((r.reset_at.getTime() - now.getTime()) / 1000) } : null;
}

/** Deletes `key` and every key starting with `${key}|`. */
export async function clearKeys(key: string, db: Db = pool()): Promise<void> {
  await db.query("DELETE FROM rate_limits WHERE key = $1 OR starts_with(key, $1 || '|')", [key]);
}

export async function resetRateLimits(db: Db = pool()): Promise<void> {
  nextSweep = 0;
  await db.query("DELETE FROM rate_limits");
}
