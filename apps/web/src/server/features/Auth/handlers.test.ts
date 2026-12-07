import { beforeEach, expect, test } from "bun:test";
import { POST as logoutRoute } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/me/route";
import { clearSessionCookie } from "../../http/cookies";
import { authed, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

test("logout → 204, clears cookie, session gone; unauthenticated → 401", async () => {
  const { cookie } = await authed(await makeUser());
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
