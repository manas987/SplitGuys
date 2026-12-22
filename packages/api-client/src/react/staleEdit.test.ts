import { afterEach, expect, test } from "bun:test";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { fakeFetch, json } from "../testUtils.ts";
import { pendingExpense } from "./pending.ts";
import { dismissWrite, isFinalError, pendingWrite, queryDefaults, registerQueue, send, watchConflicts } from "./offline.ts";

afterEach(() => onlineManager.setOnline(true));
const input = { groupId: "g", description: "Dinner", currencyCode: "USD", amountMinor: "100", date: "2026-01-01",
  payers: [{ userId: "a", amountMinor: "100" }], split: { type: "equal" as const, userIds: ["a", "b"] }, baseUpdatedAt: "v1" };
const setup = (answer: Parameters<typeof fakeFetch>[0]) => {
  const f = fakeFetch(answer);
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, createApi({ baseUrl: "", fetch: f.fetch }));
  return { ...f, qc };
};
const tick = () => new Promise((r) => setTimeout(r, 10));

test("a stale edit is not retried: it stays failed, is announced, and the lists refetch", async () => {
  const message = "This expense was changed by someone else. Reopen it to see the latest.";
  const { qc, calls } = setup(() => json(409, { error: { code: "STALE_EDIT", message } }));
  qc.setQueryData(["expenses", "list", {}], {});
  const shown: string[] = [];
  watchConflicts(qc, (m) => shown.push(m));
  await send(qc, "updateExpense", { expenseId: "e", input }, false);
  await tick();
  expect(calls).toHaveLength(1);
  expect(pendingWrite(qc.getMutationCache().getAll()[0]!)?.failed).toBe(message);
  expect(shown).toEqual([message]);
  expect(qc.getQueryState(["expenses", "list", {}])!.isInvalidated).toBe(true);
});

test("my own two queued edits of one expense don't conflict with each other", async () => {
  let n = 1;
  const { qc, calls } = setup(() => json(200, { id: "e", updatedAt: `v${++n}` }));
  onlineManager.setOnline(false);
  await send(qc, "updateExpense", { expenseId: "e", input });
  await send(qc, "updateExpense", { expenseId: "e", input: { ...input, description: "Lunch" } });
  onlineManager.setOnline(true);
  await qc.resumePausedMutations();
  expect(calls.map((c) => JSON.parse(String(c.init.body)).baseUpdatedAt)).toEqual(["v1", "v2"]);
});

test("hunt #26: a stale edit is final, so it leaves the lists and is listed to dismiss; dismissing removes it", async () => {
  const { qc } = setup(() => json(409, { error: { code: "STALE_EDIT", message: "changed" } }));
  await send(qc, "updateExpense", { expenseId: "e1", input }, true).catch(() => {});
  const [m] = qc.getMutationCache().getAll();
  const w = pendingWrite(m!, () => undefined)!;
  expect(w.final).toBe(true);
  expect(isFinalError({ status: 409 })).toBe(true);
  expect(isFinalError({ status: 429 })).toBe(false);
  expect(isFinalError({ status: 503 })).toBe(false);
  dismissWrite(qc, m!.mutationId);
  expect(qc.getMutationCache().getAll()).toHaveLength(0);
});

test("hunt #27: a queued edit, seen as an expense, carries its split so the next edit can start from it", async () => {
  const { qc } = setup(() => new Promise(() => {}));
  onlineManager.setOnline(false);
  const [A, B] = ["6f1b1d9e-6a7e-4f3c-9a51-1e2f3a4b5c6d", "7a2c2e0f-7b8f-4a4d-8b62-2f3a4b5c6d7e"];
  const edit = { ...input, groupId: null, baseUpdatedAt: "2026-01-01T00:00:00Z", payers: [{ userId: A, amountMinor: "100" }], split: { type: "equal" as const, userIds: [A, B] } };
  void send(qc, "updateExpense", { expenseId: A, input: edit }, false);
  const [m] = qc.getMutationCache().getAll();
  expect(pendingExpense(m!, A)?.splitInput).toEqual({ payers: edit.payers, split: edit.split });
});
