import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { makeExpense, makeFriends, makeGroup, makeUser, resetDb, waitForLockWaiters } from "../../test/fixtures";
import { addMember, createGroup, deleteGroup, groupDetail, listGroups, removeMember, restoreGroup, updateGroup } from "./groupsService";

beforeEach(resetDb);
const code = (e: unknown) => (e as HttpError).code;
const fail = (p: Promise<unknown>) => p.then(() => "resolved", code);

test("create: creator auto-added, members must be friends, default currency from creator", async () => {
  const me = await makeUser({ name: "Me" });
  const bob = await makeUser({ name: "Bob" });
  const stranger = await makeUser();
  await makeFriends(me, bob);
  expect(await fail(createGroup(pool(), me.id, { name: "X", type: "trip", memberIds: [stranger.id] }))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  const g = await createGroup(pool(), me.id, { name: "Trip", type: "trip", memberIds: [bob.id, me.id] });
  expect(g).toMatchObject({ name: "Trip", type: "trip", simplifyDebts: false, defaultCurrency: "USD", deletedAt: null });
  expect(g.members.map((m) => m.name)).toEqual(["Bob", "Me"]);
  expect(g.myBalances).toEqual([]);
  expect(g.originalDebts).toEqual([]);
  const { rows } = await pool().query("SELECT visible_to FROM activities WHERE type = 'group_created'");
  expect(rows[0].visible_to.sort()).toEqual([me.id, bob.id].sort());
});

test("detail: balances, original vs simplified debts; stranger → 404", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  // a→b→c→… chain: b owes a 100, c owes b 100 → simplified: c owes a 100
  await makeExpense({ by: a, participants: [b], amountMinor: 100n, groupId: g.id });
  await makeExpense({ by: b, participants: [c], amountMinor: 100n, groupId: g.id });
  await updateGroup(pool(), a.id, g.id, { simplifyDebts: true }); // groups start unsimplified
  const d = await groupDetail(pool(), g.id, a.id);
  expect(d.myBalances).toEqual([{ currencyCode: "USD", amountMinor: "100" }]);
  expect(d.originalDebts).toHaveLength(2);
  expect(d.simplifiedDebts).toEqual([{ fromUserId: c.id, toUserId: a.id, currencyCode: "USD", amountMinor: "100" }]);
  expect(d.memberBalances.find((m) => m.userId === b.id)!.balances).toEqual([]);
  await updateGroup(pool(), a.id, g.id, { simplifyDebts: false });
  expect((await groupDetail(pool(), g.id, a.id)).simplifiedDebts).toHaveLength(2);
  expect(await fail(groupDetail(pool(), g.id, (await makeUser()).id))).toBe("NOT_FOUND");
});

test("list: my non-deleted groups; delete/restore", async () => {
  const me = await makeUser();
  const g1 = await makeGroup(me, [], { name: "A" });
  await makeGroup(me, [], { name: "B" });
  await makeGroup(await makeUser(), [], { name: "Other" });
  expect((await listGroups(pool(), me.id)).map((g) => g.name)).toEqual(["A", "B"]);
  await deleteGroup(pool(), me.id, g1.id);
  expect((await listGroups(pool(), me.id)).map((g) => g.name)).toEqual(["B"]);
  expect((await groupDetail(pool(), g1.id, me.id)).deletedAt).not.toBeNull();
  const r = await restoreGroup(pool(), me.id, g1.id);
  expect(r.deletedAt).toBeNull();
});

test("delete: blocked while anyone in the group owes; any member can delete once settled", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  await makeExpense({ by: b, participants: [b, c], groupId: g.id }); // a isn't involved, still blocked
  expect(await fail(deleteGroup(pool(), a.id, g.id))).toBe("BALANCE_NOT_ZERO");
  expect((await groupDetail(pool(), g.id, a.id)).deletedAt).toBeNull();
  await makeExpense({ by: c, participants: [b, c], groupId: g.id }); // evens it out
  await deleteGroup(pool(), a.id, g.id);
  expect((await groupDetail(pool(), g.id, a.id)).deletedAt).not.toBeNull();
});

test("deleted group: rename and add-member → 404", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a);
  await deleteGroup(pool(), a.id, g.id);
  expect(await fail(updateGroup(pool(), a.id, g.id, { name: "x" }))).toBe("NOT_FOUND");
  expect(await fail(addMember(pool(), a.id, g.id, { userId: b.id }))).toBe("NOT_FOUND");
});

test("update: patches fields, logs group_updated; non-member → 404", async () => {
  const me = await makeUser();
  const g = await makeGroup(me);
  const u = await updateGroup(pool(), me.id, g.id, { name: "New", type: "home", defaultCurrency: "EUR" });
  expect(u).toMatchObject({ name: "New", type: "home", defaultCurrency: "EUR" });
  expect(await fail(updateGroup(pool(), (await makeUser()).id, g.id, { name: "x" }))).toBe("NOT_FOUND");
  const { rowCount } = await pool().query("SELECT 1 FROM activities WHERE type = 'group_updated'");
  expect(rowCount).toBe(1);
});

test("addMember: friend by id, non-friend → 422, email → invited + friendship, duplicate → 409", async () => {
  const me = await makeUser();
  const bob = await makeUser();
  const stranger = await makeUser();
  await makeFriends(me, bob);
  const g = await makeGroup(me);
  expect(await fail(addMember(pool(), me.id, g.id, { userId: stranger.id }))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  const d = await addMember(pool(), me.id, g.id, { userId: bob.id });
  expect(d.members.map((m) => m.id)).toContain(bob.id);
  expect(await fail(addMember(pool(), me.id, g.id, { userId: bob.id }))).toBe("ALREADY_MEMBER");
  expect(await fail(addMember(pool(), me.id, g.id, { email: "erin@example.com" }))).toBe("VALIDATION_ERROR");
  const d2 = await addMember(pool(), me.id, g.id, { email: "erin@example.com", name: "Erin" });
  const erin = d2.members.find((m) => m.name === "Erin")!;
  expect(erin.status).toBe("invited");
  const { rowCount } = await pool().query("SELECT 1 FROM friendships WHERE $1 IN (user_low, user_high)", [erin.id]);
  expect(rowCount).toBe(1);
  expect(await fail(addMember(pool(), stranger.id, g.id, { userId: bob.id }))).toBe("NOT_FOUND");
});

test("removeMember: blocked while balance ≠ 0; leave self; non-member target → 404", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  expect(await fail(removeMember(pool(), a.id, g.id, b.id))).toBe("BALANCE_NOT_ZERO");
  await removeMember(pool(), a.id, g.id, c.id);
  expect(await fail(removeMember(pool(), a.id, g.id, c.id))).toBe("NOT_FOUND");
  expect(await fail(groupDetail(pool(), g.id, c.id))).toBe("NOT_FOUND");
  const { rows } = await pool().query("SELECT visible_to FROM activities WHERE type = 'member_removed'");
  expect(rows[0].visible_to).toContain(c.id);
});

test("membership is checked inside the write tx (no TOCTOU): a member removed mid-request gets 404", async () => {
  const [a, c] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [c]);
  const tx = await pool().connect();
  try {
    await tx.query("BEGIN");
    await tx.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [g.id, c.id]);
    const pending = fail(updateGroup(pool(), c.id, g.id, { name: "Hijack" }));
    await waitForLockWaiters(1); // updateGroup is now blocked on the removed membership row
    await tx.query("COMMIT");
    expect(await pending).toBe("NOT_FOUND");
  } finally {
    tx.release();
  }
  const { rows } = await pool().query("SELECT name FROM groups WHERE id = $1", [g.id]);
  expect(rows[0].name).not.toBe("Hijack");
});

test("delete/restore that change nothing log no activity (B-29)", async () => {
  const me = await makeUser();
  const g = await makeGroup(me, []);
  const count = async () => Number((await pool().query("SELECT count(*) FROM activities WHERE group_id = $1", [g.id])).rows[0].count);
  const before = await count();
  await restoreGroup(pool(), me.id, g.id); // not deleted
  expect(await count()).toBe(before);
  await deleteGroup(pool(), me.id, g.id);
  await deleteGroup(pool(), me.id, g.id); // already deleted
  expect(await count()).toBe(before + 1);
});

test("audit: an empty PATCH changes nothing and logs no activity", async () => {
  const a = await makeUser();
  const g = await makeGroup(a, [await makeUser()]);
  const before = (await pool().query("SELECT count(*)::int AS n FROM activities")).rows[0].n;
  await updateGroup(pool(), a.id, g.id, {});
  expect((await pool().query("SELECT count(*)::int AS n FROM activities")).rows[0].n).toBe(before);
});
