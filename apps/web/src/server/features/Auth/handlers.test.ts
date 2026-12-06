import { beforeEach, expect, test } from "bun:test";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { GET as meGet } from "@/app/api/me/route";
import { clearSessionCookie } from "../../http/cookies";
import { makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { recordFailure } from "./handlers";
import { call, errCode } from "../../test/http";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

test("web signup → 201, httpOnly cookie, no token in body", async () => {
  const r = await call(signupRoute, {
    body: { name: "Ann", email: "Ann@Example.com", password: "longpassword" },
  });
  expect(r.status).toBe(201);
  const body = (await r.json()) as { user: { email: string }; token?: string };
  expect(body.user.email).toBe("ann@example.com");
  expect(body.token).toBeUndefined();
  const cookie = r.headers.get("set-cookie")!;
  expect(cookie).toContain("sw_session=");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("SameSite=Lax");
});

test("mobile login → token in body, no cookie; token works as Bearer", async () => {
  const u = await makeUser();
  const r = await call(loginRoute, {
    body: { email: u.email, password: u.password, client: "mobile" },
  });
  expect(r.status).toBe(200);
  expect(r.headers.get("set-cookie")).toBeNull();
  const { token } = (await r.json()) as { token: string };
  const me = await call(meGet, { as: { bearer: `Bearer ${token}` } });
  expect(me.status).toBe(200);
  expect(((await me.json()) as { id: string }).id).toBe(u.id);
});

test("bad login → 401 INVALID_CREDENTIALS; foreign origin → 403", async () => {
  const u = await makeUser();
  const r = await call(loginRoute, { body: { email: u.email, password: "nope-nope" } });
  expect(r.status).toBe(401);
  expect(await errCode(r)).toBe("INVALID_CREDENTIALS");
  const x = await call(loginRoute, {
    body: { email: u.email, password: u.password },
    headers: { origin: "https://evil.example" },
  });
  expect(x.status).toBe(403);
});

test("5 failures per (email, client) lock it for 15 min (even with the right password)", async () => {
  const u = await makeUser();
  for (let i = 0; i < 5; i++)
    expect((await call(loginRoute, { body: { email: u.email, password: "wrong-pass" } })).status).toBe(401);
  const r = await call(loginRoute, { body: { email: u.email, password: u.password } });
  expect(r.status).toBe(429);
  expect(r.headers.get("retry-after")).toBeTruthy();
}, 30_000);

test("lockout is per (email, client): an attacker's failures don't lock the victim out", async () => {
  process.env.TRUST_PROXY = "true";
  try {
    const u = await makeUser();
    const from = (ip: string) => ({ "x-forwarded-for": ip });
    for (let i = 0; i < 5; i++)
      await call(loginRoute, { body: { email: u.email, password: "wrong-pass" }, headers: from("6.6.6.6") });
    expect((await call(loginRoute, { body: { email: u.email, password: u.password }, headers: from("6.6.6.6") })).status).toBe(429);
    expect((await call(loginRoute, { body: { email: u.email, password: u.password }, headers: from("7.7.7.7") })).status).toBe(200);
  } finally {
    delete process.env.TRUST_PROXY;
  }
}, 30_000);

for (const trust of [false, true])
  test(`per-email ceiling: 50 failures/hour from any clients lock the email (TRUST_PROXY=${trust})`, async () => {
    if (trust) process.env.TRUST_PROXY = "true";
    try {
      const u = await makeUser();
      const ok = () => call(loginRoute, { body: { email: u.email, password: u.password }, headers: { "x-forwarded-for": "8.8.8.8" } });
      for (let i = 0; i < 49; i++) await recordFailure(u.email, `10.0.0.${i}`);
      expect((await ok()).status).toBe(200);
      await recordFailure(u.email, "10.0.1.1");
      const r = await ok();
      expect(r.status).toBe(429);
      expect(r.headers.get("retry-after")).toBeTruthy();
    } finally {
      delete process.env.TRUST_PROXY;
    }
  }, 30_000);

test("login is limited to 10/min per client key", async () => {
  for (let i = 0; i < 10; i++)
    await call(loginRoute, { body: { email: `n${i}@example.com`, password: "whatever1" } });
  const r = await call(loginRoute, { body: { email: "z@example.com", password: "whatever1" } });
  expect(r.status).toBe(429);
}, 30_000);

test("logout → 204, clears cookie, session gone; unauthenticated → 401", async () => {
  const s = await call(signupRoute, {
    body: { name: "Ann", email: "ann@example.com", password: "longpassword" },
  });
  const cookie = s.headers.get("set-cookie")!.split(";")[0]!;
  const r = await call(logoutRoute, { method: "POST", as: { cookie } });
  expect(r.status).toBe(204);
  expect(r.headers.get("set-cookie")).toBe(clearSessionCookie());
  expect((await call(meGet, { as: { cookie } })).status).toBe(401);
  expect((await call(logoutRoute, { method: "POST" })).status).toBe(401);
});

test("GET /api/me with a bogus sw_session → 401 + clearing Set-Cookie", async () => {
  const r = await call(meGet, { as: { cookie: "sw_session=bogus" } });
  expect(r.status).toBe(401);
  expect(await errCode(r)).toBe("UNAUTHENTICATED");
  expect(r.headers.get("set-cookie")).toBe(clearSessionCookie());
});
