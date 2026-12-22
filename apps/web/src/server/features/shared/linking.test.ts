// Hunt #58 / D5: never link a deleted account; a group holds at most MAX_PEOPLE.
import { beforeEach, expect, test } from "bun:test";
import { MAX_PEOPLE } from "@repo/core";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { addMember, removeMember } from "../Groups/membersService";
import { joinByInvite } from "../Groups/invites";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);

test("adding a friend whose account was deleted → 404", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a);
  await pool().query("UPDATE users SET status = 'deleted', email = 'deleted+' || id || '@invalid' WHERE id = $1", [b.id]);
  expect(await fail(addMember(pool(), a.id, g.id, { userId: b.id }))).toBe("NOT_FOUND");
});

test("a full group refuses another member, by add or by link; a member re-opening the link is fine", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a);
  await pool().query(
    `WITH u AS (INSERT INTO users (email, name) SELECT 'f' || i || '@x.dev', 'F' || i FROM generate_series(2, $2::int) i RETURNING id)
     INSERT INTO group_members (group_id, user_id) SELECT $1, id FROM u`,
    [g.id, MAX_PEOPLE],
  );
  expect(await fail(addMember(pool(), a.id, g.id, { userId: b.id }))).toBe("GROUP_FULL");
  const { rows } = await pool().query<{ code: string }>("UPDATE groups SET invite_code = gen_random_uuid() WHERE id = $1 RETURNING invite_code AS code", [g.id]);
  expect(await fail(joinByInvite(pool(), c.id, rows[0]!.code))).toBe("GROUP_FULL");
  expect(await fail(joinByInvite(pool(), a.id, rows[0]!.code))).toBe("resolved");
});

test("the last member leaving closes the group (hunt #61)", async () => {
  const a = await makeUser();
  const g = await makeGroup(a);
  await removeMember(pool(), a.id, g.id, a.id);
  const { rows } = await pool().query("SELECT deleted_at FROM groups WHERE id = $1", [g.id]);
  expect(rows[0].deleted_at).not.toBeNull();
});
