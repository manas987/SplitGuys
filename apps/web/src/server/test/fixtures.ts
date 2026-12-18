// Test helpers for real-DB server tests. Call resetDb() in beforeEach.
import { computeShares } from "@repo/core";
import { ExpenseInput } from "@repo/validator";
import type { User } from "@repo/validator/responses";
import { pool, withTx } from "../db/client";
import { migrate } from "../db/migrate";
import { newSessionToken } from "../security/session";

/** Clears every rate-limit bucket and login-failure counter (one rate_limits table). */
export { resetRateLimits } from "../security/rateLimit";

let migrated: Promise<unknown> | undefined;

/** Migrates once per process, then truncates every table except schema_migrations. */
export async function resetDb(): Promise<void> {
  await (migrated ??= migrate(pool()));
  const { rows } = await pool().query<{ t: string }>(
    "SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  await pool().query(`TRUNCATE ${rows.map((r) => r.t).join(", ")} CASCADE`);
}

export type TestUser = User;
let seq = 0;

export async function makeUser(o: { name?: string; email?: string } = {}): Promise<TestUser> {
  const n = ++seq;
  const { rows } = await pool().query(
    `INSERT INTO users (name, email) VALUES ($1, $2)
     RETURNING id, email, name, status, default_currency AS "defaultCurrency"`,
    [o.name ?? `User ${n}`, o.email ?? `user${n}@example.com`],
  );
  return rows[0];
}

export async function makeFriends(
  a: { id: string },
  b: { id: string },
): Promise<void> {
  const [low, high] = [a.id, b.id].sort();
  await pool().query(
    "INSERT INTO friendships (user_low, user_high) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [low, high],
  );
}

/** Owner + members (all inserted into group_members). */
export async function makeGroup(
  owner: { id: string },
  members: { id: string }[] = [],
  o: { name?: string; type?: string; defaultCurrency?: string } = {},
): Promise<{ id: string; name: string }> {
  const { rows } = await pool().query<{ id: string; name: string }>(
    "INSERT INTO groups (name, type, default_currency, created_by) VALUES ($1, $2, $3, $4) RETURNING id, name",
    [
      o.name ?? `Group ${++seq}`,
      o.type ?? "other",
      o.defaultCurrency ?? "USD",
      owner.id,
    ],
  );
  const g = rows[0]!;
  for (const m of [owner, ...members])
    await pool().query(
      "INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)",
      [g.id, m.id],
    );
  return g;
}

/** Equal-split expense paid in full by `by` (or `payerId`). */
export async function makeExpense(o: {
  by: { id: string };
  participants: { id: string }[];
  amountMinor?: bigint;
  payerId?: string;
  groupId?: string | null;
  currencyCode?: string;
  description?: string;
  date?: string;
}): Promise<{ id: string }> {
  const amountMinor = o.amountMinor ?? 1000n;
  const payers = [{ userId: o.payerId ?? o.by.id, amountMinor }];
  const split = {
    type: "equal" as const,
    userIds: o.participants.map((p) => p.id),
  };
  const shares = computeShares({ amountMinor, payers, split });
  const splitInput = {
    payers: payers.map((p) => ({ ...p, amountMinor: String(p.amountMinor) })),
    split,
  };
  return withTx(async (c) => {
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO expenses (group_id, description, amount_minor, currency_code, date, split_type, split_input, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, 'equal', $6, $7, $7) RETURNING id`,
      [
        o.groupId ?? null,
        o.description ?? "Expense",
        String(amountMinor),
        o.currencyCode ?? "USD",
        o.date ?? "2026-12-01",
        splitInput,
        o.by.id,
      ],
    );
    const id = rows[0]!.id;
    for (const s of shares)
      await c.query("INSERT INTO expense_shares VALUES ($1, $2, $3, $4)", [
        id,
        s.userId,
        String(s.paidMinor),
        String(s.owedMinor),
      ]);
    return { id };
  });
}

/** Creates a session row; `cookie` is a Cookie header value, `bearer` an Authorization header value. */
export async function authed(user: {
  id: string;
}): Promise<{ token: string; cookie: string; bearer: string }> {
  const { token, hash } = newSessionToken();
  await pool().query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (decode($1, 'hex'), $2, now() + interval '30 days')",
    [hash, user.id],
  );
  return { token, cookie: `sw_session=${token}`, bearer: `Bearer ${token}` };
}

/** Parsed ExpenseInput (server shape) from wire-format overrides; defaults to a non-group USD 10.00 "Dinner". */
export const expenseInput = (o: Record<string, unknown>) =>
  ExpenseInput.parse({
    groupId: null,
    description: "Dinner",
    currencyCode: "USD",
    amountMinor: "1000",
    date: "2026-12-01",
    ...o,
  });

/**
 * Race tests: waits until at least `n` queries (starting with `prefix`, if given) are stuck on a lock.
 * Throws if that never happens, so a race test can't pass without actually racing (T-04).
 */
export async function waitForLockWaiters(n = 1, prefix = ""): Promise<void> {
  for (let i = 0; i < 150; i++) {
    const { rows } = await pool().query<{ c: number }>(
      `SELECT count(*)::int AS c FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE $1`, [`${prefix}%`]);
    if (rows[0]!.c >= n) return;
    await Bun.sleep(20);
  }
  throw new Error(`never saw ${n} lock waiter(s)${prefix ? ` for ${prefix}` : ""}: the race didn't happen`);
}
