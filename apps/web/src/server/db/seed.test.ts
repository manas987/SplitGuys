import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getFriend } from "../features/Friends/friendsService";
import { groupDetail } from "../features/Groups/groupsService";
import { resetDb } from "../test/fixtures";
import { pool } from "./client";
import { seed } from "./seed";

let dir: string;
const prev = process.env.RECEIPTS_DIR;
const ids: Record<string, string> = {};
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "sw-seed-"));
  process.env.RECEIPTS_DIR = dir;
  await resetDb();
  await seed(pool());
  await seed(pool()); // idempotent: truncates first
  const { rows } = await pool().query<{ id: string; email: string }>("SELECT id, email FROM users");
  for (const r of rows) ids[r.email.split("@")[0]!] = r.id;
});
afterAll(() => {
  process.env.RECEIPTS_DIR = prev;
  rmSync(dir, { recursive: true, force: true });
});

const groupId = async (name: string) =>
  (await pool().query<{ id: string }>("SELECT id FROM groups WHERE name = $1", [name])).rows[0]!.id;
const nets = async (name: string, currency: string) => {
  const d = await groupDetail(pool(), await groupId(name), ids.alice!);
  const out: Record<string, string> = {};
  for (const m of d.memberBalances) {
    const b = m.balances.find((x) => x.currencyCode === currency);
    if (b) out[Object.keys(ids).find((k) => ids[k] === m.userId)!] = b.amountMinor;
  }
  return out;
};

test("demo users are active (they sign in with emailed codes); erin is an invited placeholder", async () => {
  const { rows } = await pool().query("SELECT status, default_currency FROM users WHERE email IN ('erin@example.com', 'alice@example.com') ORDER BY email");
  expect(rows).toEqual([{ status: "active", default_currency: "INR" }, { status: "invited", default_currency: "USD" }]);
});

test("pinned group nets (spec §8)", async () => {
  expect(await nets("Goa Trip", "INR")).toEqual({ alice: "360000", bob: "-20000", carol: "-220000", erin: "-120000" });
  expect(await nets("Goa Trip", "USD")).toEqual({ alice: "4500", bob: "-2250", carol: "-2250" });
  expect(await nets("Flat 4B", "USD")).toEqual({ alice: "-30000", dave: "30000" });
});

test("non-group: alice owes bob $15.00; friendships, comment and receipt exist", async () => {
  const f = await getFriend(pool(), ids.alice!, ids.bob!);
  expect(f.groups.find((g) => g.groupId === null)!.balances).toEqual([{ currencyCode: "USD", amountMinor: "-1500" }]);
  const { rowCount } = await pool().query("SELECT 1 FROM friendships");
  expect(rowCount).toBe(5);
  const hotel = await pool().query(
    `SELECT (SELECT count(*)::int FROM comments c WHERE c.expense_id = e.id) AS comments,
            (SELECT count(*)::int FROM receipts r WHERE r.expense_id = e.id) AS receipts
     FROM expenses e WHERE description = 'Hotel'`,
  );
  expect(hotel.rows[0]).toEqual({ comments: 1, receipts: 1 });
});

test("the seeded receipt's file exists in this env's RECEIPTS_DIR (served without ENOENT)", async () => {
  const { rows } = await pool().query<{ storage_key: string }>("SELECT storage_key FROM receipts");
  expect(rows).toHaveLength(1);
  expect(existsSync(join(dir, rows[0]!.storage_key))).toBe(true);
});

test("refuses to run in production", async () => {
  const penv = process.env as Record<string, string | undefined>;
  const env = penv.NODE_ENV;
  penv.NODE_ENV = "production";
  try {
    await expect(seed(pool())).rejects.toThrow("production");
  } finally {
    penv.NODE_ENV = env;
  }
});

test("refuses a non-local database or a live Blob token (never wipe a remote DB from a laptop)", async () => {
  const { seedRefusal } = await import("./seed");
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@localhost:5435/x" })).toBeNull();
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@127.0.0.1/x" })).toBeNull();
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@ep-cool-1.neon.tech/db" })).toContain("not local");
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@ep-cool-1.neon.tech/db", SEED_ALLOW_REMOTE: "ep-cool-1.neon.tech" })).toBeNull();
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@localhost/x", BLOB_READ_WRITE_TOKEN: "t" })).toContain("BLOB_READ_WRITE_TOKEN");
  expect(seedRefusal({ DATABASE_URL: "postgres://u:p@localhost/x", NODE_ENV: "production" })).toContain("production");
});
