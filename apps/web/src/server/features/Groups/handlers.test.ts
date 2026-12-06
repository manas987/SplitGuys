import { beforeEach, expect, test } from "bun:test";
import { GET as listRoute, POST as createRoute } from "@/app/api/groups/route";
import { DELETE as delRoute, GET as getRoute, PATCH as patchRoute } from "@/app/api/groups/[id]/route";
import { POST as restoreRoute } from "@/app/api/groups/[id]/restore/route";
import { POST as addMemberRoute } from "@/app/api/groups/[id]/members/route";
import { DELETE as removeMemberRoute } from "@/app/api/groups/[id]/members/[userId]/route";
import { authed, makeFriends, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

test("group routes: create 201, get/patch 200, members add 201 / remove 204, delete 204, restore 200", async () => {
  const me = await makeUser();
  const bob = await makeUser();
  await makeFriends(me, bob);
  const as = await authed(me);
  const created = await call(createRoute, { body: { name: "Trip", memberIds: [] }, as });
  expect(created.status).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const params = { id };
  expect((await call(listRoute, { as })).status).toBe(200);
  expect((await call(getRoute, { params, as })).status).toBe(200);
  expect((await call(patchRoute, { method: "PATCH", body: { simplifyDebts: false }, params, as })).status).toBe(200);
  expect((await call(addMemberRoute, { body: { userId: bob.id }, params, as })).status).toBe(201);
  const dup = await call(addMemberRoute, { body: { userId: bob.id }, params, as });
  expect(await errCode(dup)).toBe("ALREADY_MEMBER");
  expect((await call(removeMemberRoute, { method: "DELETE", params: { id, userId: bob.id }, as })).status).toBe(204);
  expect((await call(delRoute, { method: "DELETE", params, as })).status).toBe(204);
  expect((await call(restoreRoute, { method: "POST", params, as })).status).toBe(200);
});

test("stranger gets 404 on another group; bad id → 404", async () => {
  const me = await makeUser();
  const as = await authed(me);
  const created = await call(createRoute, { body: { name: "Mine" }, as });
  const { id } = (await created.json()) as { id: string };
  const other = await authed(await makeUser());
  expect((await call(getRoute, { params: { id }, as: other })).status).toBe(404);
  expect((await call(getRoute, { params: { id: "nope" }, as })).status).toBe(404);
});
