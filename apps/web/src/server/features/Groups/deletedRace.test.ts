import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { makeGroup, makeUser, resetDb, waitForLockWaiters } from "../../test/fixtures";
import { deleteAccount } from "../Me/deleteAccount";
import { groupDetail } from "./groupView";
import { restoreGroup, updateGroup } from "./groupsService";
import { addMember, removeMember } from "./membersService";

beforeEach(resetDb);

// hunt #65: a group write that started while the group was being deleted must not land in the deleted group.
for (const [what, write] of [
  ["settings", (me: string, g: string) => updateGroup(pool(), me, g, { name: "Renamed" })],
  ["add member", async (me: string, g: string) => addMember(pool(), me, g, { email: "new@example.com", name: "New" })],
] as const)
  test(`hunt #65: ${what} racing a group delete → 404, nothing changed`, async () => {
    const a = await makeUser();
    const g = await makeGroup(a, []);
    const deleter = await pool().connect();
    try {
      await deleter.query("BEGIN");
      await deleter.query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, a.id]);
      const w = write(a.id, g.id).then(() => 200, (e: { status?: number }) => e.status);
      await waitForLockWaiters(1);
      await deleter.query("COMMIT");
      expect(await w).toBe(404);
    } finally {
      await deleter.query("ROLLBACK").catch(() => {});
      deleter.release();
    }
    const { rows } = await pool().query("SELECT name, (SELECT count(*)::int FROM group_members WHERE group_id = $1) AS n FROM groups WHERE id = $1", [g.id]);
    expect(rows[0]).toMatchObject({ n: 1 });
    expect(rows[0].name).not.toBe("Renamed");
  }, 15000);

test("hunt #63: a restored group doesn't list deleted accounts as members (apps would preselect them)", async () => {
  const [a, x] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [x]);
  await pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, a.id]);
  await deleteAccount(pool(), x.id); // keeps the membership in the deleted group
  await restoreGroup(pool(), a.id, g.id);
  expect((await groupDetail(pool(), g.id, a.id)).members.map((m) => m.id)).toEqual([a.id]);
});

test("hunt #73: member activity carries the member's name; deleting the account scrubs it", async () => {
  const [a, x] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Xena" })];
  const g = await makeGroup(a, [x]);
  await removeMember(pool(), a.id, g.id, x.id);
  const name = async () => (await pool().query("SELECT payload->>'memberName' AS n FROM activities WHERE type = 'member_removed' AND group_id = $1", [g.id])).rows[0]?.n;
  expect(await name()).toBe("Xena");
  await deleteAccount(pool(), x.id);
  expect(await name()).toBe("Deleted user");
});
