// Auth flows (§9): CSRF on login/signup, rate limits, uniform login, cookie flags, logout revocation.
import { describe, expect, test } from "bun:test";
import { pool } from "../db/client";
import { authed } from "../test/fixtures";
import { EVIL, api, world } from "./authzKit";

const login = (email: string, password: string, o: Parameters<typeof api>[2] = {}) =>
  api("POST", "auth/login", { body: { email, password }, ...o });
const signup = (email: string, o: Parameters<typeof api>[2] = {}) =>
  api("POST", "auth/signup", { body: { name: "New", email, password: "Password123!" }, ...o });

describe("CSRF on auth", () => {
  test("login/signup from a foreign Origin → 403", async () => {
    const w = await world();
    expect((await login(w.a.email, w.a.password, { origin: EVIL })).status).toBe(403);
    expect((await signup("x@example.com", { origin: EVIL })).status).toBe(403);
  });
  test("mobile login (no Origin, no cookie) → 200 with token", async () => {
    const w = await world();
    const r = await api("POST", "auth/login", { origin: null, body: { email: w.a.email, password: w.a.password, client: "mobile" } });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { token?: string }).token).toBeString();
  });
});

describe("cookies", () => {
  test("web signup sets HttpOnly SameSite=Lax cookie, no token in body, no secrets", async () => {
    await world();
    const r = await signup("fresh@example.com");
    expect(r.status).toBe(201);
    const c = r.headers.get("set-cookie") ?? "";
    expect(c).toMatch(/^sw_session=[\w-]{20,};/);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    const text = await r.text();
    expect(text).not.toMatch(/"token"|scrypt\$|password/i);
  });
});

describe("user enumeration", () => {
  test("unknown email, invited user and wrong password give identical 401s with similar timing", async () => {
    const w = await world();
    await pool().query("INSERT INTO users (name, email, status) VALUES ('Inv', 'invited@example.com', 'invited')");
    const cases = [
      () => login("nobody@example.com", "Password123!"),
      () => login("invited@example.com", "Password123!"),
      () => login(w.a.email, "WrongPassword!"),
    ];
    const bodies: string[] = [];
    const times = cases.map(() => Infinity);
    for (let i = 0; i < 3; i++) // interleaved, best-of-3: robust to load spikes
      for (const [k, run] of cases.entries()) {
        const t = performance.now();
        const r = await run();
        times[k] = Math.min(times[k]!, performance.now() - t);
        expect(r.status).toBe(401);
        bodies.push(await r.text());
      }
    expect(new Set(bodies).size).toBe(1);
    expect(JSON.parse(bodies[0]!).error.code).toBe("INVALID_CREDENTIALS");
    // All three must run one scrypt (~100ms+); skipping it would be ~100x faster, so /3 tolerates CPU noise.
    expect(Math.min(...times)).toBeGreaterThan(Math.max(...times) / 3);
  }, 30_000);
});

describe("rate limits", () => {
  test("login: 10/min per client → 11th is 429 with Retry-After", async () => {
    await world();
    for (let i = 0; i < 10; i++) expect((await login(`u${i}@example.com`, "x")).status).toBe(401);
    const r = await login("u99@example.com", "x");
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  }, 30_000);
  test("login: 5 failures/15 min per email → locked even with the right password", async () => {
    const w = await world();
    for (let i = 0; i < 5; i++) await login(w.a.email, "wrong-password");
    expect((await login(w.a.email, w.a.password)).status).toBe(429);
  }, 30_000);
  test("spoofed X-Forwarded-For does not mint new buckets (TRUST_PROXY=false)", async () => {
    await world();
    for (let i = 0; i < 10; i++) await login(`v${i}@example.com`, "x", { headers: { "x-forwarded-for": `10.0.0.${i}` } });
    expect((await login("v99@example.com", "x", { headers: { "x-forwarded-for": "10.9.9.9" } })).status).toBe(429);
  }, 30_000);
  test("signup: 10/hour per client → 11th is 429", async () => {
    await world();
    for (let i = 0; i < 10; i++) expect((await signup(`s${i}@example.com`)).status).toBe(201);
    expect((await signup("s99@example.com")).status).toBe(429);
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
