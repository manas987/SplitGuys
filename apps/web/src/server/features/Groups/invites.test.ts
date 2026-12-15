import { beforeEach, expect, test } from "bun:test";
import { POST as JOIN, GET as PREVIEW } from "@/app/api/invites/[code]/route";
import { POST as LINK, PATCH as RESET } from "@/app/api/groups/[id]/invite/route";
import { pool } from "../../db/client";
import { authed, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";

beforeEach(resetDb);

test("member gets a stable link; a stranger previews and joins once; reset kills the old link", async () => {
  const [me, bob, eve] = [await makeUser({ name: "Me" }), await makeUser({ name: "Bob" }), await makeUser({ name: "Eve" })];
  const g = await makeGroup(me, [bob], { name: "Goa" });
  const asMe = await authed(me), asEve = await authed(eve);

  const a = await (await call(LINK, { as: asMe, params: { id: g.id } })).json();
  const b = await (await call(LINK, { as: await authed(bob), params: { id: g.id } })).json();
  expect(a.code).toBe(b.code);
  expect(a.url).toEndWith(`/join/${a.code}`);

  expect(await (await call(PREVIEW, { as: asEve, params: { code: a.code } })).json()).toEqual({ groupId: g.id, name: "Goa", memberCount: 2, isMember: false });
  expect(await (await call(JOIN, { as: asEve, params: { code: a.code } })).json()).toEqual({ groupId: g.id });
  expect((await call(JOIN, { as: asEve, params: { code: a.code } })).status).toBe(200); // idempotent
  const { rows } = await pool().query("SELECT count(*)::int AS n FROM activities WHERE type = 'member_added' AND actor_id = $1", [eve.id]);
  expect(rows[0].n).toBe(1);

  const fresh = await (await call(RESET, { as: asMe, params: { id: g.id } })).json();
  expect(fresh.code).not.toBe(a.code);
  expect((await call(JOIN, { as: await authed(await makeUser()), params: { code: a.code } })).status).toBe(404);
});

test("non-members can't get a link; unknown codes 404; signed-out 401", async () => {
  const [me, eve] = [await makeUser(), await makeUser()];
  const g = await makeGroup(me, []);
  expect((await call(LINK, { as: await authed(eve), params: { id: g.id } })).status).toBe(404);
  expect((await call(PREVIEW, { as: await authed(eve), params: { code: crypto.randomUUID() } })).status).toBe(404);
  expect((await call(JOIN, { params: { code: crypto.randomUUID() } })).status).toBe(401);
});
