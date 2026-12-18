import { expect, test } from "bun:test";
import { MutationObserver, onlineManager, QueryClient } from "@tanstack/react-query";
import { applyPending, pendingExpense } from "./pending.ts";

const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", ID = "33333333-3333-4333-8333-333333333333";
const pending = (key: string, vars: unknown) => {
  const qc = new QueryClient();
  onlineManager.setOnline(false); // stays paused = pending
  void new MutationObserver(qc, { mutationKey: [key], mutationFn: async () => ({}) }).mutate(vars as never).catch(() => {});
  onlineManager.setOnline(true);
  return qc.getMutationCache().getAll()[0]!;
};

test("a pending expense looks like the server's row: same shares and my net", () => {
  const m = pending("createExpense", { id: ID, groupId: null, description: "jj", currencyCode: "INR", amountMinor: "800", date: "2026-12-14",
    payers: [{ userId: A, amountMinor: "800" }], split: { type: "equal", userIds: [A, B] } });
  const e = pendingExpense(m, A, [{ id: B, name: "Ben" } as never])!;
  expect(e).toMatchObject({ id: ID, description: "jj", amountMinor: "800", myNetMinor: "400", isPayment: false, deletedAt: null });
  expect(e.shares).toEqual([{ userId: A, paidMinor: "800", owedMinor: "400" }, { userId: B, paidMinor: "0", owedMinor: "400" }]);
  expect(e.users.map((u) => u.name)).toEqual(["Ben"]);
});

test("a pending payment is a payment row; non-create writes are ignored", () => {
  const p = pendingExpense(pending("createPayment", { id: ID, groupId: null, fromUserId: A, toUserId: B, amountMinor: "500", currencyCode: "INR", date: "2026-12-14" }), A)!;
  expect(p).toMatchObject({ isPayment: true, description: "Payment", myNetMinor: "500" });
  expect(pendingExpense(pending("deleteExpense", ID), A)).toBeNull();
});

test("a pending edit is built under the edited expense's id", () => {
  const m = pending("updateExpense", { expenseId: ID, input: { groupId: null, description: "new", currencyCode: "INR", amountMinor: "600", date: "2026-12-14",
    payers: [{ userId: A, amountMinor: "600" }], split: { type: "equal", userIds: [A, B] } } });
  expect(pendingExpense(m, A)).toMatchObject({ id: ID, description: "new", myNetMinor: "300" });
});

test("an edit or delete of a still-pending add is applied to that add's row", () => {
  const row = (id: string, description: string, pendingKey: number) => ({ id, description, groupId: "g", date: "2026-12-14", updatedAt: "t", deletedAt: null, shares: [], pendingKey }) as never;
  const saved = [{ id: "s1", description: "Old", groupId: "g", date: "2026-12-01", updatedAt: "t", deletedAt: null, shares: [] }] as never[];
  const out = applyPending(saved, [
    { kind: "add", e: row("p1", "Taxi", 1) },
    { kind: "edit", e: row("p1", "Cab", 2) },
    { kind: "add", e: row("p2", "Lunch", 3) },
    { kind: "delete", id: "p2", pendingKey: 4 },
  ]);
  expect(out.map((e) => [e.id, e.description, e.deletedAt])).toEqual([["p2", "Lunch", "t"], ["p1", "Cab", null], ["s1", "Old", null]]);
  expect(applyPending(saved, [{ kind: "add", e: row("p1", "Taxi", 1) }], { groupId: "other" }).map((e) => e.id)).toEqual(["s1"]);
});
