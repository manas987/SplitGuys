// Security review fixes: atomic attempt reservation, success doesn't count, login vs reset race.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { DELETE as delRoute } from "@/app/api/me/route";
import { pool } from "../../db/client";
import { authed, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { authHooks } from "./authService";
import { recordFailure } from "./handlers";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});
afterEach(() => {
  authHooks.afterVerify = async () => {};
});

const login = (email: string, password: string) => call(loginRoute, { body: { email, password } });

test("10 concurrent wrong-password logins from one client → at most 5 reach password verification", async () => {
  const u = await makeUser();
  const r = await Promise.all(Array.from({ length: 10 }, () => login(u.email, "wrong-pass")));
  const statuses = r.map((x) => x.status);
  expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5);
  expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(5);
  expect(statuses.every((s) => s === 401 || s === 429)).toBe(true);
}, 30_000);

test("a successful login doesn't count as a failure", async () => {
  const u = await makeUser();
  for (let i = 0; i < 4; i++) expect((await login(u.email, "wrong-pass")).status).toBe(401);
  for (let i = 0; i < 3; i++) expect((await login(u.email, u.password)).status).toBe(200);
  expect((await login(u.email, "wrong-pass")).status).toBe(401); // 5th failure still allowed
  expect((await login(u.email, u.password)).status).toBe(429);
}, 30_000);

test("login racing a password reset: password changed after verify → no session, 401", async () => {
  const u = await makeUser();
  authHooks.afterVerify = async () => {
    await pool().query("UPDATE users SET password_hash = 'changed-by-reset' WHERE id = $1", [u.id]);
  };
  const r = await login(u.email, u.password);
  expect(r.status).toBe(401);
  expect(await errCode(r)).toBe("INVALID_CREDENTIALS");
  expect(Number((await pool().query("SELECT count(*) FROM sessions WHERE user_id = $1", [u.id])).rows[0].count)).toBe(0);
});

test("DELETE /me ignores the email-wide cap (an attacker can't block a signed-in victim), uses the pair key", async () => {
  const u = await makeUser();
  const s = await authed(u);
  for (let i = 0; i < 50; i++) await recordFailure(u.email, `10.0.0.${i}`); // distributed guessing hit the email cap
  expect((await login(u.email, u.password)).status).toBe(429); // login keeps the cap
  const del = (password: string) => call(delRoute, { method: "DELETE", body: { password }, as: { cookie: s.cookie } });
  for (let i = 0; i < 5; i++) expect((await del("wrong-pass")).status).toBe(401);
  expect((await del(u.password)).status).toBe(429); // but its own (email, client) failures still lock
  await resetRateLimits();
  for (let i = 0; i < 50; i++) await recordFailure(u.email, `10.0.0.${i}`);
  expect((await del(u.password)).status).toBe(204);
}, 60_000);
