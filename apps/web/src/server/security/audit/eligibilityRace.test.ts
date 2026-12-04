// §9 Authz: expense/payment eligibility is checked outside the write tx with no lock, so a concurrent
// member removal (balance 0 at check time) leaves a non-member holding a share in the group.
// Fix: run checkEligibility inside withTx and lock membership rows (FOR SHARE) like groups do.
import { expect, test } from "bun:test";
import { pool } from "../../db/client";
import { makeFriends, makeUser } from "../../test/fixtures";
import { api, expenseBody, world } from "../authzKit";

test("member removed while an expense is in flight must not end up owing in that group", async () => {
  const w = await world();
  const h = await makeUser({ name: "Hank" });
  await makeFriends(w.a, h);
  await pool().query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [w.g.id, h.id]);

  // Hold back expense INSERTs (reads still pass) to open the check→write window deterministically.
  const blocker = await pool().connect();
  await blocker.query("BEGIN; LOCK TABLE expenses IN SHARE MODE");
  const create = api("POST", "expenses", { auth: w.A, body: expenseBody(w.g.id, w.a.id, [w.a.id, h.id]) });
  for (let i = 0; i < 100; i++) {
    const { rowCount } = await pool().query(
      "SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE 'INSERT INTO expenses%'",
    );
    if (rowCount) break;
    await Bun.sleep(20);
  }
  const removed = await api("DELETE", "groups/[id]/members/[userId]", {
    auth: w.A, params: { id: w.g.id, userId: h.id },
  });
  await blocker.query("COMMIT");
  blocker.release();
  const created = await create;

  const { rows } = await pool().query(
    `SELECT 1 FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
     WHERE e.group_id = $1 AND s.user_id = $2
       AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = e.group_id AND m.user_id = s.user_id)`,
    [w.g.id, h.id],
  );
  expect({ removed: removed.status, created: created.status, orphanShares: rows.length }).toMatchObject({ orphanShares: 0 });
}, 30000);
