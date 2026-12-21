import { beforeEach, expect, test } from "bun:test";
import { GET as listRoute, POST as createRoute } from "@/app/api/expenses/route";
import { DELETE as delRoute, GET as getRoute, PATCH as patchRoute } from "@/app/api/expenses/[id]/route";
import { POST as restoreRoute } from "@/app/api/expenses/[id]/restore/route";
import { authed, makeFriends, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";

beforeEach(resetDb);

test("expense routes: create 201 (money as strings), get, patch, list, delete 204, restore 200", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const as = await authed(a);
  const body = {
    groupId: null, description: "Taxi", currencyCode: "USD", amountMinor: "1000", date: "2026-12-01",
    payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] },
  };
  const r = await call(createRoute, { body, as });
  expect(r.status).toBe(201);
  const e = (await r.json()) as { id: string; amountMinor: unknown; myNetMinor: unknown };
  expect(e.amountMinor).toBe("1000");
  expect(e.myNetMinor).toBe("500");
  const params = { id: e.id };
  expect((await call(getRoute, { params, as })).status).toBe(200);
  expect((await call(patchRoute, { method: "PATCH", body: { ...body, description: "Cab" }, params, as })).status).toBe(200);
  const list = await call(listRoute, { path: "/api/expenses?limit=1", as });
  expect(((await list.json()) as { items: unknown[] }).items).toHaveLength(1);
  const found = await call(listRoute, { path: "/api/expenses?q=cab", as });
  expect(((await found.json()) as { items: { description: string }[] }).items.map((x) => x.description)).toEqual(["Cab"]);
  expect((await call(listRoute, { path: `/api/expenses?q=${"x".repeat(101)}`, as })).status).toBe(400);
  expect((await call(delRoute, { method: "DELETE", params, as })).status).toBe(204);
  expect((await call(restoreRoute, { method: "POST", params, as })).status).toBe(200);
  expect((await call(getRoute, { params, as: await authed(await makeUser()) })).status).toBe(404);
});

test("split error → 422 SPLIT_INVALID with details.reason; bad money string → 400", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const as = await authed(a);
  const body = {
    groupId: null, description: "X", currencyCode: "USD", amountMinor: "1000", date: "2026-12-01",
    payers: [{ userId: a.id, amountMinor: "999" }], split: { type: "equal", userIds: [a.id, b.id] },
  };
  const r = await call(createRoute, { body, as });
  expect(r.status).toBe(422);
  expect(await r.json()).toMatchObject({ error: { code: "SPLIT_INVALID", details: { reason: "PAYERS_SUM_MISMATCH" } } });
  expect((await call(createRoute, { body: { ...body, amountMinor: "10.5" }, as })).status).toBe(400);
});
