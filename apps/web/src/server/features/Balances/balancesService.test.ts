import { beforeEach, expect, test } from "bun:test";
import { GET } from "@/app/api/balances/route";
import { pool } from "../../db/client";
import { authed, makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { getBalances } from "./balancesService";

beforeEach(resetDb);

test("totals per currency (never converted), friends incl. group-only people, groups with my balances", async () => {
  const [me, bob, carol] = [await makeUser({ name: "Me" }), await makeUser({ name: "Bob" }), await makeUser({ name: "Carol" })];
  await makeFriends(me, bob);
  const g = await makeGroup(me, [carol], { name: "Trip" });
  await makeExpense({ by: me, participants: [me, bob], amountMinor: 1000n });
  await makeExpense({ by: bob, participants: [me, bob], amountMinor: 400n, currencyCode: "EUR" });
  await makeExpense({ by: carol, participants: [me, carol], amountMinor: 600n, groupId: g.id });
  const b = await getBalances(pool(), me.id);
  expect(b.totals).toEqual([
    { currencyCode: "EUR", owedToMeMinor: "0", iOweMinor: "200", netMinor: "-200" },
    { currencyCode: "USD", owedToMeMinor: "500", iOweMinor: "300", netMinor: "200" },
  ]);
  expect(b.friends.map((f) => [f.user.name, f.balances])).toEqual([
    ["Bob", [{ currencyCode: "EUR", amountMinor: "-200" }, { currencyCode: "USD", amountMinor: "500" }]],
    ["Carol", [{ currencyCode: "USD", amountMinor: "-300" }]],
  ]);
  expect(b.groups).toEqual([{ groupId: g.id, name: "Trip", balances: [{ currencyCode: "USD", amountMinor: "-300" }] }]);
});

test("GET /balances → 200 / 401", async () => {
  const me = await makeUser();
  expect((await call(GET)).status).toBe(401);
  const r = await call(GET, { as: await authed(me) });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ totals: [], friends: [], groups: [] });
});
