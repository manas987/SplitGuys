import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { resetDb, resetRateLimits } from "../../test/fixtures";
import { clearLoginFailures, recordFailure } from "./handlers";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

const keys = async () =>
  (await pool().query<{ key: string }>("SELECT key FROM rate_limits ORDER BY key")).rows.map((r) => r.key);

test("failures live in Postgres (shared by every instance): one pair row + one email row", async () => {
  await recordFailure("a@example.com", "1.1.1.1");
  await recordFailure("a@example.com", "2.2.2.2");
  expect(await keys()).toEqual(["login-fail:a@example.com", "login-fail:a@example.com|1.1.1.1", "login-fail:a@example.com|2.2.2.2"]);
  const { rows } = await pool().query("SELECT count FROM rate_limits WHERE key = 'login-fail:a@example.com'");
  expect(rows[0].count).toBe(2);
});

test("clearLoginFailures drops that email's rows only (LIKE wildcards in emails are literal)", async () => {
  await recordFailure("a_b@example.com", "local");
  await recordFailure("axb@example.com", "local");
  await recordFailure("a_b@example.com.evil", "local");
  await clearLoginFailures("a_b@example.com");
  expect(await keys()).toEqual([
    "login-fail:a_b@example.com.evil",
    "login-fail:a_b@example.com.evil|local",
    "login-fail:axb@example.com",
    "login-fail:axb@example.com|local",
  ]);
});
