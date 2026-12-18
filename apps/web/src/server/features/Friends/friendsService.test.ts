import { beforeEach, expect, test } from "bun:test";
import { GET as listRoute, POST as addRoute } from "@/app/api/friends/route";
import { DELETE as delRoute, GET as getRoute } from "@/app/api/friends/[userId]/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { authed, makeExpense, makeFriends, makeGroup, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { listExpenses } from "../Expenses/expensesService";
import { addFriend, getFriend, listFriends, removeFriend } from "./friendsService";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});
const code = (e: unknown) => (e as HttpError).code;
const fail = (p: Promise<unknown>) => p.then(() => "resolved", code);

test("list: friends sorted by name with per-currency balances (+ = they owe me)", async () => {
  const me = await makeUser({ name: "Me" });
  const zed = await makeUser({ name: "Zed" });
  const amy = await makeUser({ name: "Amy" });
  await makeFriends(me, zed);
  await makeFriends(me, amy);
  await makeExpense({ by: me, participants: [me, zed], amountMinor: 1000n });
  await makeExpense({ by: zed, participants: [me, zed], amountMinor: 400n, currencyCode: "EUR" });
  const out = await listFriends(pool(), me.id);
  expect(out.map((f) => f.user.name)).toEqual(["Amy", "Zed"]);
  expect(out[0]!.balances).toEqual([]);
  expect(out[1]!.balances).toEqual([
    { currencyCode: "EUR", amountMinor: "-200" },
    { currencyCode: "USD", amountMinor: "500" },
  ]);
});

test("add: existing user, unknown email → invited placeholder, self → 400, duplicate → 409", async () => {
  const me = await makeUser();
  const bob = await makeUser({ email: "bob@example.com", name: "Bob" });
  const f = await addFriend(pool(), me.id, { email: "bob@example.com" });
  expect(f).toEqual({ user: { id: bob.id, name: "Bob", status: "active" }, balances: [] });
  expect(code(await addFriend(pool(), me.id, { email: "bob@example.com" }).catch((e) => e))).toBe("ALREADY_FRIENDS");
  expect(code(await addFriend(pool(), me.id, { email: me.email }).catch((e) => e))).toBe("VALIDATION_ERROR");
  expect(code(await addFriend(pool(), me.id, { email: "new@example.com" }).catch((e) => e))).toBe("VALIDATION_ERROR");
  const inv = await addFriend(pool(), me.id, { email: "new@example.com", name: "Newbie" });
  expect(inv.user.status).toBe("invited");
  const { rows } = await pool().query("SELECT type, visible_to FROM activities WHERE type = 'friend_added'");
  expect(rows).toHaveLength(2);
  expect(rows[0].visible_to).toContain(bob.id);
});

test("get: detail with per-group breakdown; not a friend → 404", async () => {
  const me = await makeUser();
  const bob = await makeUser();
  const stranger = await makeUser();
  await makeFriends(me, bob);
  const g = await makeGroup(me, [bob], { name: "Trip" });
  await makeExpense({ by: me, participants: [me, bob], groupId: g.id, amountMinor: 600n });
  await makeExpense({ by: bob, participants: [me, bob], amountMinor: 200n });
  const d = await getFriend(pool(), me.id, bob.id);
  expect(d.balances).toEqual([{ currencyCode: "USD", amountMinor: "200" }]);
  expect(d.groups).toContainEqual({ groupId: g.id, groupName: "Trip", balances: [{ currencyCode: "USD", amountMinor: "300" }] });
  expect(d.groups).toContainEqual({ groupId: null, groupName: null, balances: [{ currencyCode: "USD", amountMinor: "-100" }] });
  expect(code(await getFriend(pool(), me.id, stranger.id).catch((e) => e))).toBe("NOT_FOUND");
});

test("remove: 409 when balance not zero, else deleted", async () => {
  const me = await makeUser();
  const bob = await makeUser();
  await makeFriends(me, bob);
  const e = await makeExpense({ by: me, participants: [me, bob] });
  expect(code(await removeFriend(pool(), me.id, bob.id).catch((x) => x))).toBe("BALANCE_NOT_ZERO");
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [e.id, me.id]);
  await removeFriend(pool(), me.id, bob.id);
  expect(code(await getFriend(pool(), me.id, bob.id).catch((x) => x))).toBe("NOT_FOUND");
  expect(code(await removeFriend(pool(), me.id, bob.id).catch((x) => x))).toBe("NOT_FOUND");
});

test("routes: list/add/get/delete status codes", async () => {
  const me = await makeUser();
  const bob = await makeUser({ email: "bob@example.com" });
  const as = await authed(me);
  expect((await call(listRoute)).status).toBe(401);
  const add = await call(addRoute, { body: { email: "bob@example.com" }, as });
  expect(add.status).toBe(201);
  expect((await call(listRoute, { as })).status).toBe(200);
  expect((await call(getRoute, { params: { userId: bob.id }, as })).status).toBe(200);
  const dup = await call(addRoute, { body: { email: "bob@example.com" }, as });
  expect(dup.status).toBe(409);
  expect(await errCode(dup)).toBe("ALREADY_FRIENDS");
  expect((await call(delRoute, { method: "DELETE", params: { userId: bob.id }, as })).status).toBe(204);
  expect((await call(getRoute, { params: { userId: bob.id }, as })).status).toBe(404);
});

test("a group co-member who isn't a friend opens like a friend; a stranger is 404 (B-10)", async () => {
  const [a, b, s] = [await makeUser(), await makeUser({ name: "Co" }), await makeUser()];
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const d = await getFriend(pool(), a.id, b.id);
  expect(d.user.name).toBe("Co");
  expect(d.groups.map((x) => x.groupId)).toEqual([g.id]);
  expect((await listExpenses(pool(), a.id, { friendId: b.id, limit: 20 })).items).toHaveLength(1);
  expect(await fail(getFriend(pool(), a.id, s.id))).toBe("NOT_FOUND");
  expect(await fail(listExpenses(pool(), a.id, { friendId: s.id, limit: 20 }))).toBe("NOT_FOUND");
  expect(await fail(removeFriend(pool(), a.id, b.id))).toBe("NOT_FOUND");
});

test("nobody sees other people's emails: friends, group members, comments, activity (U-20)", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a, [b]);
  const e = await makeExpense({ by: b, participants: [a, b], groupId: g.id });
  await pool().query("INSERT INTO comments (expense_id, user_id, kind, content) VALUES ($1, $2, 'user', 'hi')", [e.id, b.id]);
  const { getBalances } = await import("../Balances/balancesService");
  const { groupDetail } = await import("../Groups/groupsService");
  const { listComments } = await import("../Comments/commentsService");
  const { listActivity } = await import("../Activity/activityService");
  const seen = JSON.stringify([
    await listFriends(pool(), a.id), await getFriend(pool(), a.id, b.id), await getBalances(pool(), a.id),
    await groupDetail(pool(), g.id, a.id), await listComments(pool(), a.id, e.id), await listActivity(pool(), a.id, { limit: 50 }),
  ]);
  expect(seen).not.toContain(b.email);
  expect(seen).not.toContain('"email"');
});

test("add by userId: only someone I share a group or expense with; strangers 404 (U-20)", async () => {
  const [a, b, s] = [await makeUser(), await makeUser({ name: "Co" }), await makeUser()];
  await makeGroup(a, [b]);
  expect(code(await addFriend(pool(), a.id, { userId: s.id }).catch((x) => x))).toBe("NOT_FOUND");
  expect((await addFriend(pool(), a.id, { userId: b.id })).user).toEqual({ id: b.id, name: "Co", status: "active" });
  expect(code(await addFriend(pool(), a.id, { userId: b.id }).catch((x) => x))).toBe("ALREADY_FRIENDS");
});
