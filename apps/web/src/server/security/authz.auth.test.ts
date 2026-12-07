// Auth flows (§9): CSRF on start/verify, cookie flags, rate limits, logout revocation.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pool } from "../db/client";
import { issueCode } from "../features/EmailAuth/emailAuthService";
import { bg } from "../features/EmailAuth/handlers";
import { authed } from "../test/fixtures";
import { EVIL, api, world } from "./authzKit";

const start = (email: string, o: Parameters<typeof api>[2] = {}) => api("POST", "auth/start", { body: { email }, ...o });
const verify = (email: string, code: string, o: Parameters<typeof api>[2] = {}, extra: Record<string, unknown> = {}) =>
  api("POST", "auth/verify", { body: { email, code, ...extra }, ...o });

// Codes are mailed via after() (needs a Next request scope): run them now, into a throwaway outbox.
const saved = { after: bg.after, outbox: process.env.MAIL_OUTBOX_DIR };
const outbox = mkdtempSync(join(tmpdir(), "outbox-"));
beforeAll(() => {
  bg.after = (task) => void task();
  process.env.MAIL_OUTBOX_DIR = outbox;
});
afterAll(() => {
  bg.after = saved.after;
  saved.outbox === undefined ? delete process.env.MAIL_OUTBOX_DIR : (process.env.MAIL_OUTBOX_DIR = saved.outbox);
  rmSync(outbox, { recursive: true, force: true });
});

describe("CSRF on auth", () => {
  test("start/verify from a foreign Origin → 403", async () => {
    const w = await world();
    expect((await start(w.a.email, { origin: EVIL })).status).toBe(403);
    expect((await verify(w.a.email, await issueCode(pool(), w.a.email), { origin: EVIL })).status).toBe(403);
  });
  test("mobile verify (no Origin, no cookie) → 200 with token", async () => {
    const w = await world();
    const r = await verify(w.a.email, await issueCode(pool(), w.a.email), { origin: null }, { client: "mobile" });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { token?: string }).token).toBeString();
  });
});

describe("cookies", () => {
  test("web verify sets HttpOnly SameSite=Lax cookie, no token in body, no secrets", async () => {
    const w = await world();
    const r = await verify(w.a.email, await issueCode(pool(), w.a.email));
    expect(r.status).toBe(200);
    const c = r.headers.get("set-cookie") ?? "";
    expect(c).toMatch(/^sw_session=[\w-]{20,};/);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    const text = await r.text();
    expect(text).not.toMatch(/"token"|code_?hash|token_?hash/i);
  });
});

describe("rate limits", () => {
  test("start: 30/hour per client → 31st is 429 with Retry-After", async () => {
    await world();
    for (let i = 0; i < 30; i++) expect((await start(`s${i}@example.com`)).status).toBe(200);
    const r = await start("s99@example.com");
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  }, 60_000);
  test("verify: 30 per 10 min per client → 31st is 429", async () => {
    await world();
    for (let i = 0; i < 30; i++) expect((await verify(`c${i}@example.com`, "123456")).status).toBe(400);
    expect((await verify("c99@example.com", "123456")).status).toBe(429);
  }, 60_000);
  test("spoofed X-Forwarded-For does not mint new buckets (TRUST_PROXY=false)", async () => {
    await world();
    for (let i = 0; i < 30; i++) await verify(`v${i}@example.com`, "123456", { headers: { "x-forwarded-for": `10.0.0.${i}` } });
    expect((await verify("v99@example.com", "123456", { headers: { "x-forwarded-for": "10.9.9.9" } })).status).toBe(429);
  }, 60_000);
});

describe("logout", () => {
  test("deletes the session: cookie and bearer both stop working; cookie cleared", async () => {
    const w = await world();
    const r = await api("POST", "auth/logout", { auth: w.A });
    expect(r.status).toBe(204);
    expect(r.headers.get("set-cookie") ?? "").toMatch(/sw_session=;.*Max-Age=0/);
    expect((await api("GET", "me", { auth: w.A })).status).toBe(401);
    expect((await api("GET", "me", { auth: w.A, via: "bearer" })).status).toBe(401);
  });
  test("logout only revokes the current session", async () => {
    const w = await world();
    const other = await authed(w.a);
    await api("POST", "auth/logout", { auth: w.A, via: "bearer" });
    expect((await api("GET", "me", { auth: other })).status).toBe(200);
  });
  test("anonymous logout → 401; foreign Origin → 403", async () => {
    const w = await world();
    expect((await api("POST", "auth/logout")).status).toBe(401);
    expect((await api("POST", "auth/logout", { auth: w.A, origin: EVIL })).status).toBe(403);
  });
  test("expired session → 401", async () => {
    const w = await world();
    await pool().query("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [w.a.id]);
    expect((await api("GET", "me", { auth: w.A })).status).toBe(401);
  });
});
