import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { AmountMinor, PageQuery } from "@repo/validator";
import { z } from "zod";
import { authed, makeUser, resetDb, resetRateLimits } from "../test/fixtures";
import { pool } from "../db/client";
import { clearSessionCookie } from "./cookies";
import { notFound } from "./errors";
import { clientKey, route } from "./route";

const ORIGIN = process.env.APP_ORIGIN!;
const ID = "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b";
const call = (
  h: ReturnType<typeof route>,
  {
    method = "GET",
    headers = {},
    body,
    path = "/api/x",
    params = {},
  }: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    path?: string;
    params?: Record<string, string>;
  } = {},
) =>
  h(new Request(`http://localhost${path}`, { method, headers, body }), {
    params: Promise.resolve(params),
  });
const post = (headers: Record<string, string>, body = "{}") => ({
  method: "POST",
  headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
  body,
});
const err = async (r: Response) =>
  ((await r.json()) as { error: { code: string; details?: unknown } }).error;

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

describe("serialization", () => {
  test("plain return → 200 JSON with bigint as string", async () => {
    const r = await call(
      route({ auth: false }, () => ({ amountMinor: 1234n })),
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ amountMinor: "1234" });
  });
  test("undefined → 204; Response passes through", async () => {
    expect((await call(route({ auth: false }, () => undefined))).status).toBe(
      204,
    );
    expect(
      (
        await call(
          route({ auth: false }, () => new Response("x", { status: 201 })),
        )
      ).status,
    ).toBe(201);
  });
  test("thrown HttpError → its status; unknown → 500 INTERNAL", async () => {
    expect(
      (
        await call(
          route({ auth: false }, () => {
            throw notFound();
          }),
        )
      ).status,
    ).toBe(404);
    const log = spyOn(console, "error").mockImplementation(() => {});
    const r = await call(
      route({ auth: false }, () => {
        throw new Error("boom");
      }),
    );
    log.mockRestore();
    expect(r.status).toBe(500);
    expect((await err(r)).code).toBe("INTERNAL");
  });
});

describe("auth", () => {
  const me = route({ auth: true }, ({ user }) => ({ id: user.id }));
  test("no credentials → 401 UNAUTHENTICATED", async () => {
    const r = await call(me);
    expect(r.status).toBe(401);
    expect((await err(r)).code).toBe("UNAUTHENTICATED");
  });
  test("cookie or bearer resolves the user", async () => {
    const u = await makeUser();
    const { cookie, bearer } = await authed(u);
    expect(await (await call(me, { headers: { cookie } })).json()).toEqual({
      id: u.id,
    });
    expect(
      await (await call(me, { headers: { authorization: bearer } })).json(),
    ).toEqual({ id: u.id });
  });
  test("auth: false routes get user = null without a DB lookup", async () => {
    const r = await call(
      route({ auth: false }, ({ user }) => ({ user })),
      { headers: { cookie: "sw_session=x" } },
    );
    expect(await r.json()).toEqual({ user: null });
  });
  test("stale sw_session cookie (unknown, expired, revoked) → 401 that clears it", async () => {
    const u = await makeUser();
    const { cookie, token } = await authed(u);
    const stale = async (c: string) => {
      const r = await call(me, { headers: { cookie: c } });
      expect(r.status).toBe(401);
      expect(r.headers.get("set-cookie")).toBe(clearSessionCookie());
    };
    await stale("sw_session=bogus");
    await pool().query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    await stale(cookie);
    await pool().query("DELETE FROM sessions");
    await stale(`sw_session=${token}`);
  });
  test("401 without a cookie, or via Bearer, sets no cookie", async () => {
    expect((await call(me)).headers.get("set-cookie")).toBeNull();
    const r = await call(me, { headers: { authorization: "Bearer nope" } });
    expect(r.status).toBe(401);
    expect(r.headers.get("set-cookie")).toBeNull();
  });
});

describe("origin check on non-GET", () => {
  const h = route({ auth: false }, () => ({ ok: true }));
  test("foreign origin → 403 CSRF_REJECTED", async () => {
    const r = await call(h, post({ origin: "https://evil.example" }));
    expect(r.status).toBe(403);
    expect((await err(r)).code).toBe("CSRF_REJECTED");
  });
  test("no Origin + cookie → 403; no Origin + Bearer → ok; matching origin → ok", async () => {
    expect(
      (await call(h, { method: "POST", headers: { cookie: "sw_session=x" } }))
        .status,
    ).toBe(403);
    expect(
      (
        await call(h, {
          method: "POST",
          headers: { authorization: "Bearer x", cookie: "sw_session=x" },
        })
      ).status,
    ).toBe(200);
    expect((await call(h, post({}))).status).toBe(200);
  });
  test("GET is never origin-checked", async () => {
    expect(
      (
        await call(h, {
          headers: { origin: "https://evil.example", cookie: "sw_session=x" },
        })
      ).status,
    ).toBe(200);
  });
});

describe("body and query parsing", () => {
  const h = route(
    { auth: false, body: z.object({ amountMinor: AmountMinor }) },
    ({ body }) => ({
      isBigint: typeof body.amountMinor === "bigint",
    }),
  );
  test("valid JSON body is parsed with zod (money → bigint)", async () => {
    expect(
      await (await call(h, post({}, '{"amountMinor":"500"}'))).json(),
    ).toEqual({ isBigint: true });
  });
  test("non-JSON content type → 415", async () => {
    const r = await call(
      h,
      post({ "content-type": "text/plain" }, '{"amountMinor":"500"}'),
    );
    expect(r.status).toBe(415);
    expect((await err(r)).code).toBe("UNSUPPORTED_MEDIA_TYPE");
  });
  test("malformed JSON and zod failure → 400 VALIDATION_ERROR (with details)", async () => {
    expect((await call(h, post({}, "{nope"))).status).toBe(400);
    const r = await call(h, post({}, '{"amountMinor":1.5}'));
    expect(r.status).toBe(400);
    const e = await err(r);
    expect(e.code).toBe("VALIDATION_ERROR");
    expect(e.details).toHaveProperty("fieldErrors.amountMinor");
  });
  test("audit: a JSON body over the cap → 413 before parsing", async () => {
    const r = await call(h, post({ "content-length": String(4 * 1024 * 1024) }, '{"amountMinor":"500"}'));
    expect(r.status).toBe(413);
    expect((await call(h, post({}, JSON.stringify({ amountMinor: "500", pad: "x".repeat(3.5 * 1024 * 1024) })))).status).toBe(413);
  });
  test("query string is parsed and coerced", async () => {
    const q = route({ auth: false, query: PageQuery }, ({ query }) => query);
    expect(
      await (await call(q, { path: "/api/x?limit=5&cursor=abc" })).json(),
    ).toEqual({ limit: 5, cursor: "abc" });
    expect((await call(q, { path: "/api/x?limit=99" })).status).toBe(400);
  });
});

test("path params must be UUIDs (else 404) and are passed through", async () => {
  const h = route({ auth: false }, ({ params }) => params);
  expect(await (await call(h, { params: { id: ID } })).json()).toEqual({
    id: ID,
  });
  expect((await call(h, { params: { id: "1 OR 1=1" } })).status).toBe(404);
});

test("path params are lower-cased so Map lookups and locks match Postgres ids", async () => {
  const h = route({ auth: false }, ({ params }) => params);
  const res = await call(h, { params: { id: ID.toUpperCase() } });
  expect(await res.json()).toEqual({ id: ID.toLowerCase() });
});

describe("rate limit", () => {
  test("per client: over the limit → 429 RATE_LIMITED with Retry-After", async () => {
    const h = route(
      { auth: false, rateLimit: { name: "t", limit: 2, windowMs: 60_000 } },
      () => ({}),
    );
    expect((await call(h)).status).toBe(200);
    expect((await call(h)).status).toBe(200);
    const r = await call(h);
    expect(r.status).toBe(429);
    expect((await err(r)).code).toBe("RATE_LIMITED");
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
  });
  test("per user: buckets are separate per user", async () => {
    const h = route(
      {
        auth: true,
        rateLimit: { name: "u", limit: 1, windowMs: 60_000, per: "user" },
      },
      () => ({}),
    );
    const a = await authed(await makeUser());
    const b = await authed(await makeUser());
    expect((await call(h, { headers: { cookie: a.cookie } })).status).toBe(200);
    expect((await call(h, { headers: { cookie: a.cookie } })).status).toBe(429);
    expect((await call(h, { headers: { cookie: b.cookie } })).status).toBe(200);
  });
});

describe("clientKey", () => {
  const req = (xff?: string) => new Request("http://localhost/x", { headers: xff ? { "x-forwarded-for": xff } : {} });
  afterEach(() => {
    delete process.env.TRUST_PROXY;
    (process.env as Record<string, string>).NODE_ENV = "test";
  });
  test("TRUST_PROXY: rightmost x-forwarded-for entry (the one our proxy appended), not the client-controlled first", () => {
    process.env.TRUST_PROXY = "true";
    expect(clientKey(req("1.1.1.1, 9.9.9.9"))).toBe("9.9.9.9");
    expect(clientKey(req("2.2.2.2, 9.9.9.9"))).toBe("9.9.9.9");
    expect(clientKey(req("8.8.8.8"))).toBe("8.8.8.8");
    expect(clientKey(req())).toBe("local");
  });
  test("no TRUST_PROXY: one bucket; in production warns once", () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    expect(clientKey(req("1.1.1.1"))).toBe("local");
    expect(warn).not.toHaveBeenCalled();
    (process.env as Record<string, string>).NODE_ENV = "production";
    clientKey(req());
    clientKey(req());
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

test("NUL or a lone surrogate anywhere in the body or query → 400, never a DB 500 (hunt #82)", async () => {
  const h = route({ auth: false, body: z.object({ a: z.string() }) }, ({ body }) => body);
  for (const a of ["x\u0000y", "\ud800"]) expect((await call(h, post({}, JSON.stringify({ a })))).status).toBe(400);
  expect((await call(h, post({}, JSON.stringify({ a: "ok 👍" })))).status).toBe(200);
  const q = route({ auth: false, query: z.object({ q: z.string() }) }, () => ({}));
  expect((await call(q, { path: "/api/x?q=%00" })).status).toBe(400);
});
