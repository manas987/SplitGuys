import { afterEach, expect, test } from "bun:test";
import { dehydrate, hydrate, onlineManager, QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { fakeFetch, json } from "../testUtils.ts";
import { pendingWrite, persistOptions, queryDefaults, registerQueue, send } from "./offline.ts";

const exp = { groupId: "g", description: "Dinner", currencyCode: "INR", amountMinor: "120000", date: "2026-01-01",
  payers: [{ userId: "a", amountMinor: "120000" }], split: { type: "equal" as const, userIds: ["a", "b"] } };

afterEach(() => onlineManager.setOnline(true));

function setup() {
  const f = fakeFetch((c) => json(200, { id: JSON.parse(String(c.init.body ?? "{}")).id ?? "x" }));
  const api = createApi({ baseUrl: "", fetch: f.fetch });
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, api);
  return { ...f, api, qc };
}

test("offline: a queued create resolves null right away, keeps a client id, and is listed as pending", async () => {
  const { qc, calls } = setup();
  onlineManager.setOnline(false);
  expect(await send(qc, "createExpense", exp)).toBeNull();
  expect(calls).toHaveLength(0);
  const [m] = qc.getMutationCache().getAll();
  expect(m!.state.isPaused).toBe(true);
  expect(pendingWrite(m!)).toMatchObject({ description: "Dinner", amountMinor: "120000", currencyCode: "INR", groupId: "g", userIds: ["a", "b"] });
  expect((m!.state.variables as { id: string }).id).toMatch(/^[0-9a-f-]{36}$/);
});

test("survives a restart: dehydrate → hydrate in a new client → resume sends each once, in order, same id", async () => {
  const one = setup();
  onlineManager.setOnline(false);
  await send(one.qc, "createExpense", exp);
  await send(one.qc, "createComment", { expenseId: "e1", input: { content: "hi" } });
  const opts = persistOptions({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const state = JSON.parse(JSON.stringify(dehydrate(one.qc, opts.dehydrateOptions)));
  const id = one.qc.getMutationCache().getAll()[0]!.state.variables as { id: string };

  const two = setup();
  hydrate(two.qc, state);
  onlineManager.setOnline(true);
  await two.qc.resumePausedMutations();
  expect(two.calls.map((c) => c.url)).toEqual(["/api/expenses", "/api/expenses/e1/comments"]);
  expect(JSON.parse(String(two.calls[0]!.init.body)).id).toBe(id.id);
  expect(JSON.parse(String(two.calls[1]!.init.body)).id).toMatch(/^[0-9a-f-]{36}$/);
});

test("online: send returns the server response", async () => {
  const { qc } = setup();
  expect(await send(qc, "createPayment", { groupId: null, fromUserId: "a", toUserId: "b", amountMinor: "1", currencyCode: "USD", date: "2026-01-01", id: "p1" })).toEqual({ id: "p1" } as never);
});

test("only paused queueable writes and successful queries are persisted", () => {
  const { dehydrateOptions: d } = persistOptions({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const m = (key: string, isPaused: boolean) => ({ options: { mutationKey: [key] }, state: { isPaused } }) as never;
  expect(d.shouldDehydrateMutation!(m("createExpense", true))).toBe(true);
  expect(d.shouldDehydrateMutation!(m("createExpense", false))).toBe(false);
  expect(d.shouldDehydrateMutation!(m("addFriend", true))).toBe(false);
  expect(d.shouldDehydrateQuery!({ state: { status: "error" } } as never)).toBe(false);
});

test("online, don't wait: resolves null at once, stays listed until the server answers; a rejected write stays listed as failed", async () => {
  let answer!: (r: Response) => void;
  const f = fakeFetch(() => new Promise<Response>((r) => (answer = r)));
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, createApi({ baseUrl: "", fetch: f.fetch }));
  expect(await send(qc, "createExpense", exp, false)).toBeNull();
  const [m] = qc.getMutationCache().getAll();
  expect(m!.state.status).toBe("pending");
  expect(pendingWrite(m!)).toMatchObject({ description: "Dinner" });
  await new Promise((r) => setTimeout(r, 0));
  answer(json(422, { error: { code: "VALIDATION", message: "Nope" } }));
  await new Promise((r) => setTimeout(r, 10));
  expect(m!.state.status).toBe("error");
  expect(pendingWrite(m!)).toMatchObject({ description: "Dinner", failed: "Nope" });
});
