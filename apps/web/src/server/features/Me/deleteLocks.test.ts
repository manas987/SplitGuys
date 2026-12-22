import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { removeMember } from "../Groups/membersService";
import { deleteAccount } from "./deleteAccount";

beforeEach(resetDb);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("hunt #59: deleting an account waits for an in-flight expense save instead of deadlocking", async () => {
  const x = await makeUser();
  const writer = await pool().connect();
  try {
    await writer.query("BEGIN");
    await writer.query("SELECT pg_advisory_xact_lock_shared(hashtext('user:' || $1::text))", [x.id]); // lockEligible
    const del = deleteAccount(pool(), x.id).then(() => "ok", (e: { code?: string }) => e.code ?? String(e));
    await sleep(150);
    await writer.query("SELECT 1 FROM users WHERE id = $1 FOR KEY SHARE", [x.id]); // the FK check of its inserts
    await writer.query("COMMIT");
    expect(await del).toBe("ok");
  } finally {
    writer.release();
  }
});

test("hunt #59: removing a member while they delete their account never deadlocks", async () => {
  const [a, x] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [x]);
  const results = await Promise.all([
    deleteAccount(pool(), x.id).then(() => "ok", (e: { code?: string; status?: number }) => e.status ?? e.code),
    removeMember(pool(), a.id, g.id, x.id).then(() => "ok", (e: { code?: string; status?: number }) => e.status ?? e.code),
  ]);
  expect(results).not.toContain("40P01");
  expect(results.every((r) => r === "ok" || r === 404 || r === 409)).toBe(true);
});
