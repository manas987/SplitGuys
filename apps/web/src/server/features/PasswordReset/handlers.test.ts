import { afterAll, afterEach, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POST as forgotRoute } from "@/app/api/auth/forgot-password/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as resetRoute } from "@/app/api/auth/reset-password/route";
import { GET as meGet } from "@/app/api/me/route";
import { pool } from "../../db/client";
import { env } from "../../env";
import { hashToken } from "../../security/session";
import { authed, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { recordFailure } from "../Auth/handlers";
import { after } from "next/server";
import { bg } from "./handlers";

let dir: string;
const saved = { outbox: process.env.MAIL_OUTBOX_DIR, key: process.env.RESEND_API_KEY, after: bg.after };
// after() needs a Next request scope; here it runs the task right away (or holds it, to prove the 204 doesn't wait).
const tasks: Promise<unknown>[] = [];
let held: (() => unknown)[] | null = null;
beforeAll(() => {
  delete process.env.RESEND_API_KEY; // belt and braces: NODE_ENV=test already blocks Resend
  bg.after = (task) => void (held ? held.push(task) : tasks.push(Promise.resolve().then(task)));
});
afterAll(() => {
  bg.after = saved.after;
  if (saved.key !== undefined) process.env.RESEND_API_KEY = saved.key;
  saved.outbox === undefined ? delete process.env.MAIL_OUTBOX_DIR : (process.env.MAIL_OUTBOX_DIR = saved.outbox);
});
beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
  dir = mkdtempSync(join(tmpdir(), "outbox-"));
  process.env.MAIL_OUTBOX_DIR = dir;
});
afterEach(() => {
  held = null;
  rmSync(dir, { recursive: true, force: true });
});

const forgot = (email: string, headers?: Record<string, string>) => call(forgotRoute, { body: { email }, headers });
const reset = (token: string, password = "brand-new-pass") => call(resetRoute, { body: { token, password } });
const login = (email: string, password: string) => call(loginRoute, { body: { email, password } });
type Sent = { to: string; subject: string; text: string; html: string };
async function mails(): Promise<Sent[]> {
  await Promise.all(tasks);
  return readdirSync(dir).sort().map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
}
const tokenOf = (m: Sent) => new URL(m.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
async function requestToken(email: string): Promise<string> {
  expect((await forgot(email)).status).toBe(204);
  return tokenOf((await mails()).at(-1)!);
}

test("known user → 204 and one email with the reset link; only the token hash is stored", async () => {
  const u = await makeUser();
  const r = await forgot(u.email.toUpperCase());
  expect(r.status).toBe(204);
  const [m, ...rest] = await mails();
  expect(rest).toEqual([]);
  expect(m!.to).toBe(u.email);
  expect(m!.subject).toBe("Reset your SplitGuys password");
  expect(m!.text).toContain("your SplitGuys account");
  expect(`${m!.subject}${m!.text}${m!.html}`).not.toMatch(/splitwise/i);
  expect(m!.text).toContain(`${env().APP_ORIGIN}/reset-password?token=`);
  expect(m!.text).toContain("1 hour");
  expect(m!.text).toMatch(/didn't request/);
  expect(m!.html).toContain(`${env().APP_ORIGIN}/reset-password?token=`);
  const token = tokenOf(m!);
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 bytes base64url
  const { rows } = await pool().query(
    "SELECT encode(token_hash, 'hex') AS h, expires_at - created_at AS ttl FROM password_resets",
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].h).toBe(hashToken(token));
  expect(rows[0].ttl.hours).toBe(1);
});

test("mail goes out via next/server after(): the 204 doesn't wait for it, and it is still sent", async () => {
  expect(saved.after).toBe(after); // production wiring: Vercel keeps the function alive for after() work
  const u = await makeUser();
  held = [];
  expect((await forgot(u.email)).status).toBe(204);
  expect(readdirSync(dir)).toEqual([]); // response returned before the send
  expect(held).toHaveLength(1);
  await held[0]!();
  const [m] = await mails();
  expect(m!.to).toBe(u.email);
});

test("a failing transport is logged, never thrown", async () => {
  const u = await makeUser();
  held = [];
  process.env.MAIL_OUTBOX_DIR = "/dev/null/nope"; // mkdir fails
  const err = spyOn(console, "error").mockImplementation(() => {});
  try {
    expect((await forgot(u.email)).status).toBe(204);
    await held[0]!();
    expect(err).toHaveBeenCalledWith("[mail] password reset send failed:", expect.any(String));
  } finally {
    err.mockRestore();
  }
});

test("unknown and invited emails → same 204, nothing sent or stored (no enumeration)", async () => {
  await pool().query("INSERT INTO users (email, name, status) VALUES ('inv@example.com', 'Inv', 'invited')");
  for (const email of ["nobody@example.com", "inv@example.com"]) expect((await forgot(email)).status).toBe(204);
  expect(await mails()).toEqual([]);
  expect((await pool().query("SELECT 1 FROM password_resets")).rowCount).toBe(0);
});

test("reset → 204, new password works, old fails, every session revoked, no auto-login", async () => {
  const u = await makeUser();
  const s1 = await authed(u);
  const s2 = await authed(u);
  const r = await reset(await requestToken(u.email));
  expect(r.status).toBe(204);
  expect(r.headers.get("set-cookie")).toBeNull();
  for (const s of [s1.cookie, s2.cookie]) expect((await call(meGet, { as: { cookie: s } })).status).toBe(401);
  expect((await login(u.email, u.password)).status).toBe(401);
  expect((await login(u.email, "brand-new-pass")).status).toBe(200);
}, 30_000);

test("token is single-use", async () => {
  const u = await makeUser();
  const token = await requestToken(u.email);
  expect((await reset(token)).status).toBe(204);
  const again = await reset(token, "another-pass-1");
  expect(again.status).toBe(400);
  expect(await errCode(again)).toBe("INVALID_RESET_TOKEN");
}, 30_000);

test("expired, unknown and superseded tokens → 400 INVALID_RESET_TOKEN", async () => {
  const u = await makeUser();
  const first = await requestToken(u.email);
  const second = await requestToken(u.email);
  const old = await reset(first);
  expect(old.status).toBe(400);
  expect(await errCode(old)).toBe("INVALID_RESET_TOKEN");
  expect(await errCode(await reset("not-a-real-token"))).toBe("INVALID_RESET_TOKEN");
  await pool().query("UPDATE password_resets SET expires_at = now() - interval '1 second'");
  const expired = await reset(second);
  expect(expired.status).toBe(400);
  expect(await errCode(expired)).toBe("INVALID_RESET_TOKEN");
  expect((await login(u.email, u.password)).status).toBe(200); // password untouched
}, 30_000);

test("weak password → 400 VALIDATION_ERROR and the token stays usable", async () => {
  const u = await makeUser();
  const token = await requestToken(u.email);
  const weak = await reset(token, "short");
  expect(weak.status).toBe(400);
  expect(await errCode(weak)).toBe("VALIDATION_ERROR");
  expect((await reset(token)).status).toBe(204);
}, 30_000);

test("reset clears login-failure lockouts for that email", async () => {
  const u = await makeUser();
  for (let i = 0; i < 5; i++) await recordFailure(u.email, "local");
  expect((await login(u.email, u.password)).status).toBe(429);
  expect((await reset(await requestToken(u.email))).status).toBe(204);
  expect((await login(u.email, "brand-new-pass")).status).toBe(200);
}, 30_000);

test("forgot-password: 3/hour per (email, client), 10/hour per email, 5/hour per client → 429", async () => {
  process.env.TRUST_PROXY = "true";
  try {
    const from = (ip: string) => ({ "x-forwarded-for": ip });
    for (let i = 0; i < 3; i++) expect((await forgot("x@example.com", from("1.1.1.1"))).status).toBe(204);
    const r = await forgot("x@example.com", from("1.1.1.1"));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBeTruthy();
    // An attacker exhausting one client's quota doesn't stop the victim from elsewhere...
    for (let i = 0; i < 7; i++) expect((await forgot("x@example.com", from(`3.3.3.${i}`))).status).toBe(204);
    // ...but the email-wide cap (10/hour) still bounds mail volume.
    expect((await forgot("x@example.com", from("4.4.4.4"))).status).toBe(429);
    for (let i = 0; i < 5; i++) expect((await forgot(`y${i}@example.com`, from("2.2.2.2"))).status).toBe(204);
    expect((await forgot("z@example.com", from("2.2.2.2"))).status).toBe(429);
  } finally {
    delete process.env.TRUST_PROXY;
  }
});

test("reset for a user deleted after the token was issued → 400 INVALID_RESET_TOKEN, row untouched", async () => {
  const u = await makeUser();
  const token = await requestToken(u.email);
  await pool().query("UPDATE users SET status = 'deleted', password_hash = NULL WHERE id = $1", [u.id]);
  const r = await reset(token);
  expect(r.status).toBe(400);
  expect(await errCode(r)).toBe("INVALID_RESET_TOKEN");
  expect((await pool().query("SELECT status, password_hash FROM users WHERE id = $1", [u.id])).rows[0]).toEqual({ status: "deleted", password_hash: null });
});

test("reset-password is rate limited per client (10/hour)", async () => {
  for (let i = 0; i < 10; i++) expect((await reset(`bogus-${i}`)).status).toBe(400);
  expect((await reset("bogus-x")).status).toBe(429);
}, 30_000);

test("CSRF: foreign Origin → 403; no Origin (mobile) → allowed", async () => {
  expect((await forgot("a@example.com", { origin: "https://evil.example" })).status).toBe(403);
  const mobile = new Request("http://localhost/api/auth/forgot-password", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "a@example.com" }),
  });
  expect((await forgotRoute(mobile)).status).toBe(204);
});
