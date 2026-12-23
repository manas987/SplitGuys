// B-116: group and friend detail name the payments I recorded, read before the balances, so Settle up can tell a
// queued payment the server already counted (its reply was lost) from one still on its way.
import { beforeEach, expect, test } from "bun:test";
import { PaymentInput } from "@repo/validator";
import { type Db, pool } from "../../db/client";
import { makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { deleteExpense } from "../Expenses/lifecycle";
import { getFriend } from "../Friends/friendsService";
import { groupDetail } from "../Groups/groupsService";
import { createPayment } from "./paymentsService";

beforeEach(resetDb);
type Who = { id: string };
const pay = (by: Who, groupId: string | null, from: Who, to: Who) =>
  createPayment(pool(), by.id, PaymentInput.parse({ groupId, fromUserId: from.id, toUserId: to.id, amountMinor: "100", currencyCode: "USD", date: "2026-12-05" }));

test("group detail: my payments in it, newest first, deleted ones too; not others', not other groups', not expenses", async () => {
  const [me, al, bo] = [await makeUser(), await makeUser(), await makeUser()];
  const [g, h] = [await makeGroup(me, [al, bo]), await makeGroup(me, [al])];
  await makeExpense({ by: al, participants: [me, al, bo], groupId: g.id, amountMinor: 3000n }); // bo and I owe al 1000 each
  await makeExpense({ by: al, participants: [me, al], groupId: h.id, amountMinor: 2000n });
  const old = await pay(me, g.id, me, al);
  const last = await pay(me, g.id, me, al);
  await pool().query("UPDATE expenses SET created_at = now() - interval '1 hour' WHERE id = $1", [old.id]);
  await deleteExpense(pool(), me.id, old.id); // the server still has it: a retry never adds it back
  await pay(bo, g.id, bo, al); // someone else's
  await pay(me, h.id, me, al); // another group
  await makeExpense({ by: me, participants: [me, al], groupId: g.id }); // not a payment
  expect((await groupDetail(pool(), g.id, me.id)).recordedPaymentIds).toEqual([last.id, old.id]);
});

test("friend detail: my payments we're both in, in a group or none, deleted ones too; not theirs, not with others", async () => {
  const [me, fr, x] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(me, fr);
  const g = await makeGroup(me, [fr, x]);
  await makeExpense({ by: fr, participants: [me, fr], groupId: g.id, amountMinor: 2000n }); // I owe fr 1000 in g
  await makeExpense({ by: fr, participants: [me, fr], amountMinor: 2000n }); // and 1000 outside groups
  await makeExpense({ by: me, participants: [me, x], groupId: g.id, amountMinor: 2000n }); // x owes me 1000 in g
  const inGroup = await pay(me, g.id, me, fr);
  const none = await pay(me, null, me, fr);
  await deleteExpense(pool(), me.id, none.id);
  await pay(fr, g.id, me, fr); // fr recorded it
  await pay(me, g.id, x, me); // mine, but not with fr
  const ids = (await getFriend(pool(), me.id, fr.id)).recordedPaymentIds ?? [];
  expect([...ids].sort()).toEqual([inGroup.id, none.id].sort());
});

test("both are read before the balances, so every id they name is already counted in them", async () => {
  const [me, fr] = [await makeUser(), await makeUser()];
  await makeFriends(me, fr);
  const g = await makeGroup(me, [fr]);
  await makeExpense({ by: fr, participants: [me, fr], groupId: g.id });
  const log: string[] = [];
  const tag = (sql: unknown) =>
    /e\.is_payment AND e\.created_by/.test(String(sql)) ? "ids" : /FROM expenses e JOIN expense_shares s/.test(String(sql)) ? "ledger" : null;
  const db = {
    query: async (sql: string, values?: unknown[]) => {
      const t = tag(sql);
      if (t) log.push(`start ${t}`);
      try {
        return await pool().query(sql, values);
      } finally {
        if (t) log.push(`end ${t}`);
      }
    },
  } as unknown as Db;
  await groupDetail(db, g.id, me.id);
  expect(log.slice(0, 3)).toEqual(["start ids", "end ids", "start ledger"]);
  log.length = 0;
  await getFriend(db, me.id, fr.id);
  expect(log.slice(0, 3)).toEqual(["start ids", "end ids", "start ledger"]);
});
