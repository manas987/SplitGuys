import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POST as startRoute } from "@/app/api/auth/start/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { GET as meGet } from "@/app/api/me/route";
import { pool } from "../../db/client";
import { makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { issueCode } from "./emailAuthService";
import { bg } from "./handlers";

let dir: string;
const saved = { outbox: process.env.MAIL_OUTBOX_DIR, after: bg.after };
const tasks: Promise<unknown>[] = [];
beforeAll(() => {
  bg.after = (task) => void tasks.push(Promise.resolve().then(task));
});
afterAll(() => {
  bg.after = saved.after;
  saved.outbox === undefined ? delete process.env.MAIL_OUTBOX_DIR : (process.env.MAIL_OUTBOX_DIR = saved.outbox);
});
beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
  dir = mkdtempSync(join(tmpdir(), "outbox-"));
  process.env.MAIL_OUTBOX_DIR = dir;
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const start = (email: string, headers?: Record<string, string>) => call(startRoute, { body: { email }, headers });
const verify = (email: string, code: string, o: { name?: string; client?: string } = {}) =>
  call(verifyRoute, { body: { email, code, ...o } });
type Sent = { to: string; subject: string; text: string; html: string };
async function mails(): Promise<Sent[]> {
  await Promise.all(tasks);
  return readdirSync(dir).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}
async function codeFor(email: string, newUser = true): Promise<string> {
  const r = await start(email);
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ newUser });
  return (await mails()).filter((m) => m.to === email).at(-1)!.text.match(/\b(\d{6})\b/)![1]!;
}
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const invite = (email: string, name = "Placeholder") =>
  pool().query<{ id: string }>("INSERT INTO users (email, name, status) VALUES ($1, $2, 'invited') RETURNING id", [email, name]);

test("start mails a 6-digit code (subject never has it: subjects are logged); only its hash is stored, 10 min", async () => {
  const code = await codeFor("New@Example.com".toLowerCase());
  const [m] = await mails();
  expect(m!.to).toBe("new@example.com");
  expect(m!.subject).toBe("Your SplitGuys sign-in code");
  expect(m!.text).toContain(code);
  expect(m!.text).toContain("10 minutes");
  expect(m!.html).toContain(code);
  const { rows } = await pool().query("SELECT encode(code_hash, 'hex') AS h, expires_at - now() AS ttl FROM email_codes");
  expect(rows).toHaveLength(1);
  expect(rows[0].h).not.toContain(code);
  expect(rows[0].ttl.minutes).toBeGreaterThanOrEqual(9);
});

test("start says newUser: false for an active account, true for new and invited", async () => {
  const u = await makeUser();
  await codeFor(u.email.toUpperCase().toLowerCase(), false);
  await invite("inv@example.com");
  await codeFor("inv@example.com", true);
});

test("existing user: code → 200 + session cookie (web), no token in body; the code is single-use", async () => {
  const u = await makeUser();
  const code = await codeFor(u.email, false);
  const r = await verify(u.email, code);
  expect(r.status).toBe(200);
  const body = await r.json();
  expect(body.user).toMatchObject({ id: u.id, email: u.email });
  expect(body.token).toBeUndefined();
  const cookie = r.headers.get("set-cookie")!.split(";")[0]!;
  expect((await call(meGet, { as: { cookie } })).status).toBe(200);
  expect(await errCode(await verify(u.email, code))).toBe("INVALID_CODE");
});

test("mobile → token in the body that works as Bearer", async () => {
  const u = await makeUser();
  const body = await (await verify(u.email, await codeFor(u.email, false), { client: "mobile" })).json();
  expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect((await call(meGet, { as: { bearer: `Bearer ${body.token}` } })).status).toBe(200);
});

test("new email: name required (code kept), then 201 creates the account", async () => {
  const code = await codeFor("new@example.com");
  expect(await errCode(await verify("new@example.com", code))).toBe("NAME_REQUIRED");
  const r = await verify("new@example.com", code, { name: "  Neo  " });
  expect(r.status).toBe(201);
  expect((await r.json()).user).toMatchObject({ email: "new@example.com", name: "Neo", status: "active" });
});

test("invited placeholder is claimed (same id, so balances carry over) with the given name", async () => {
  const { rows } = await invite("inv@example.com");
  const code = await codeFor("inv@example.com");
  const body = await (await verify("inv@example.com", code, { name: "Real Name" })).json();
  expect(body.user).toMatchObject({ id: rows[0]!.id, name: "Real Name", status: "active" });
});

test("an existing user's name is left alone even if one is sent", async () => {
  const u = await makeUser({ name: "Keep Me" });
  const body = await (await verify(u.email, await codeFor(u.email, false), { name: "Hijack" })).json();
  expect(body.user.name).toBe("Keep Me");
});

test("wrong code → 400 INVALID_CODE; after 5 wrong guesses even the right code is dead", async () => {
  const u = await makeUser();
  const code = await codeFor(u.email, false);
  for (let i = 0; i < 5; i++) expect(await errCode(await verify(u.email, wrong(code)))).toBe("INVALID_CODE");
  expect(await errCode(await verify(u.email, code))).toBe("INVALID_CODE");
});

test("no code, expired code, or a replaced code → INVALID_CODE", async () => {
  const u = await makeUser();
  expect(await errCode(await verify(u.email, "123456"))).toBe("INVALID_CODE");
  const old = await codeFor(u.email, false);
  const fresh = await codeFor(u.email, false);
  if (old !== fresh) expect(await errCode(await verify(u.email, old))).toBe("INVALID_CODE");
  await pool().query("UPDATE email_codes SET expires_at = now() - interval '1 second'");
  expect(await errCode(await verify(u.email, fresh))).toBe("INVALID_CODE");
});

test("wrong guesses are capped per email per day (10) across fresh codes → 429", async () => {
  const u = await makeUser();
  for (let round = 0; round < 2; round++) {
    const code = await codeFor(u.email, false);
    for (let i = 0; i < 5; i++) expect(await errCode(await verify(u.email, wrong(code)))).toBe("INVALID_CODE");
  }
  const code = await codeFor(u.email, false);
  const r = await verify(u.email, code);
  expect(r.status).toBe(429);
  expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
});

test("a right code doesn't count toward the daily cap", async () => {
  const u = await makeUser();
  for (let i = 0; i < 12; i++) expect((await verify(u.email, await issueCode(pool(), u.email))).status).toBe(200);
}, 30_000);

test("codes are rate limited per (email, client): 5 an hour", async () => {
  const h = { "x-forwarded-for": "9.9.9.9" };
  for (let i = 0; i < 5; i++) expect((await start("spam@example.com", h)).status).toBe(200);
  const r = await start("spam@example.com", h);
  expect(r.status).toBe(429);
  expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
});

test("audit: the same right code used twice at once signs in only once", async () => {
  const { issueCode, verify } = await import("./emailAuthService");
  const { makeUser } = await import("../../test/fixtures");
  const { pool } = await import("../../db/client");
  const u = await makeUser();
  const code = await issueCode(pool(), u.email);
  const r = await Promise.allSettled([verify(pool(), { email: u.email, code }), verify(pool(), { email: u.email, code })]);
  expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
});

test("a code mail that fails to send gives its quota back (hunt #45)", async () => {
  process.env.MAIL_OUTBOX_DIR = join(dir, "missing", "\u0000"); // the outbox write fails
  for (let i = 0; i < 6; i++) expect((await start("q@x.io")).status).toBe(200);
  await Promise.all(tasks);
  const { rows } = await pool().query<{ count: number }>("SELECT count FROM rate_limits WHERE key = 'auth-code-email:q@x.io'");
  expect(rows[0]?.count ?? 0).toBe(0);
});
