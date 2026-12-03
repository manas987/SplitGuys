import { beforeEach, expect, test } from "bun:test";
import { pool } from "../db/client";
import { authed, makeUser, resetDb } from "../test/fixtures";
import { resolveUser, sessionToken } from "./auth";

const req = (headers: Record<string, string>) =>
  new Request("http://localhost/api/me", { headers });

beforeEach(resetDb);

test("sessionToken: Bearer wins over cookie; cookie fallback; none → null", () => {
  expect(
    sessionToken(req({ authorization: "Bearer b1", cookie: "sw_session=c1" })),
  ).toBe("b1");
  expect(sessionToken(req({ cookie: "x=1; sw_session=c1" }))).toBe("c1");
  expect(sessionToken(req({ authorization: "Basic abc" }))).toBeNull();
  expect(sessionToken(req({}))).toBeNull();
});

test("resolveUser returns the camelCase user for a valid cookie or bearer", async () => {
  const u = await makeUser({ name: "Alice", email: "alice@example.com" });
  const { cookie, bearer } = await authed(u);
  const expected = {
    id: u.id,
    email: "alice@example.com",
    name: "Alice",
    status: "active" as const,
    defaultCurrency: "USD",
  };
  expect(await resolveUser(req({ cookie }))).toEqual(expected);
  expect(await resolveUser(req({ authorization: bearer }))).toEqual(expected);
});

test("resolveUser: unknown, expired, or Bearer-overridden tokens → null", async () => {
  const u = await makeUser();
  const { cookie, token } = await authed(u);
  expect(await resolveUser(req({ cookie: "sw_session=nope" }))).toBeNull();
  expect(
    await resolveUser(req({ authorization: "Bearer nope", cookie })),
  ).toBeNull();
  await pool().query(
    "UPDATE sessions SET expires_at = now() - interval '1 second'",
  );
  expect(
    await resolveUser(req({ authorization: `Bearer ${token}` })),
  ).toBeNull();
});
