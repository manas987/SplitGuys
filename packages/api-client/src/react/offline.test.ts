import { afterEach, expect, test } from "bun:test";
import { dehydrate, hydrate, onlineManager, QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { fakeFetch, json } from "../testUtils.ts";
import { ApiError, NetworkError } from "../errors.ts";
import { mutations } from "./mutations.ts";
import { CACHE_VERSION, cachedExpense, pendingWrite, persistOptions, queryDefaults, queuedOptions, registerQueue, retryWrite, send } from "./offline.ts";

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

test("queueable writes not yet confirmed (paused, still retrying, or failed) and successful queries are persisted", () => {
  const { dehydrateOptions: d } = persistOptions({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const m = (key: string, status: string, isPaused = false) => ({ options: { mutationKey: [key] }, state: { status, isPaused } }) as never;
  expect(d.shouldDehydrateMutation!(m("createExpense", "pending", true))).toBe(true);
  expect(d.shouldDehydrateMutation!(m("createExpense", "pending"))).toBe(true); // server unreachable: retrying
  expect(d.shouldDehydrateMutation!(m("createExpense", "error"))).toBe(true);
  expect(d.shouldDehydrateMutation!(m("createExpense", "success"))).toBe(false);
  expect(d.shouldDehydrateMutation!(m("addFriend", "pending", true))).toBe(false);
  expect(d.shouldDehydrateQuery!({ state: { status: "error" } } as never)).toBe(false);
});

const stored = (over: object) => {
  const mem = new Map<string, string>();
  const mutation = (status: string, isPaused: boolean) =>
    ({ mutationKey: ["createExpense"], state: { status, isPaused, variables: exp, data: undefined, error: null, failureCount: 1, failureReason: null, submittedAt: 1, context: undefined } });
  mem.set("splitguys-cache", JSON.stringify({ timestamp: Date.now(), buster: CACHE_VERSION,
    clientState: { queries: [{ queryKey: ["groups"], queryHash: '["groups"]', state: { status: "success", data: [] } }], mutations: [mutation("pending", false), mutation("error", false)] }, ...over }));
  return persistOptions({ getItem: async (k) => mem.get(k) ?? null, setItem: async () => {}, removeItem: async () => {} }).persister.restoreClient();
};

test("a cache-version bump or a month away drops cached reads but never queued writes", async () => {
  for (const over of [{ buster: "old" }, { timestamp: Date.now() - 40 * 24 * 3600_000 }]) {
    const c = (await stored(over))!;
    expect(c.buster).toBe(CACHE_VERSION);
    expect(Date.now() - c.timestamp).toBeLessThan(60_000);
    expect(c.clientState.queries).toHaveLength(0);
    expect(c.clientState.mutations).toHaveLength(2);
  }
  expect((await stored({}))!.clientState.queries).toHaveLength(1);
});

test("a write cut off mid-send (app killed) comes back paused, so it resumes; a failed one stays failed", async () => {
  const [pending, failed] = (await stored({}))!.clientState.mutations;
  expect(pending!.state).toMatchObject({ status: "pending", isPaused: true });
  expect(failed!.state).toMatchObject({ status: "error", isPaused: false });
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

test("retryWrite re-sends a failed write with the same id and drops the failed copy", async () => {
  let n = 0;
  const f = fakeFetch((c) => (++n === 1 ? json(422, { error: { code: "X", message: "Boom" } }) : json(200, { id: JSON.parse(String(c.init.body)).id })));
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, createApi({ baseUrl: "", fetch: f.fetch }));
  await send(qc, "createExpense", exp, false);
  await new Promise((r) => setTimeout(r, 10));
  const [failed] = qc.getMutationCache().getAll();
  expect(failed!.state.status).toBe("error");
  retryWrite(qc, failed!.mutationId);
  await new Promise((r) => setTimeout(r, 10));
  const all = qc.getMutationCache().getAll();
  expect(all).toHaveLength(1);
  expect(all[0]!.state.status).toBe("success");
  expect(JSON.parse(String(f.calls[1]!.init.body)).id).toBe((failed!.state.variables as { id: string }).id);
});

test("a queued delete or comment says which expense and lists under its group and people (cached or still-pending add)", async () => {
  const { qc } = setup();
  qc.setQueryData(["expenses", "list", { groupId: "g" }], { pages: [{ items: [{ id: "e1", description: "Dinner", groupId: "g", shares: [{ userId: "a" }, { userId: "b" }] }], nextCursor: null }], pageParams: [null] });
  onlineManager.setOnline(false);
  await send(qc, "deleteExpense", "e1");
  await send(qc, "createExpense", { ...exp, id: "e2", description: "Taxi" });
  await send(qc, "createComment", { expenseId: "e2", input: { content: "hi" } });
  const [del, , comment] = qc.getMutationCache().getAll();
  expect(pendingWrite(del!, cachedExpense(qc))).toMatchObject({ kind: "delete", description: "Delete “Dinner”", groupId: "g", userIds: ["a", "b"] });
  expect(pendingWrite(comment!, cachedExpense(qc))).toMatchObject({ kind: "comment", groupId: "g", userIds: ["a", "b"] });
  expect(pendingWrite(del!)).toMatchObject({ description: "Delete an expense", userIds: [] });
});

test("queued writes wait out a dropped connection or a 429 (Retry-After), never retry a real error (T-08)", () => {
  const qc = new QueryClient();
  const o = queuedOptions("createExpense", createApi({ baseUrl: "", fetch: fakeFetch(() => json(200, {})).fetch }), qc);
  const limited = new ApiError(429, "RATE_LIMITED", "slow", undefined, 30);
  expect(o.retry(1, new NetworkError(new Error("x")))).toBe(true);
  expect(o.retry(1, limited)).toBe(true);
  expect(o.retry(1, new ApiError(400, "VALIDATION", "bad"))).toBe(false);
  expect(o.retryDelay(1, limited)).toBe(30_000);
  expect(o.retryDelay(3, new NetworkError(new Error("x")))).toBeGreaterThan(0);
});

test("audit: queued writes are never garbage-collected (a failed one stays until dismissed)", () => {
  const { qc, api } = setup();
  expect(queuedOptions("createExpense", api, qc).gcTime).toBe(Infinity);
});

test("audit: retries gateway errors a few times, never a real 4xx", () => {
  const { qc, api } = setup();
  const retry = queuedOptions("createExpense", api, qc).retry;
  expect(retry(0, new ApiError(503, "INTERNAL", "x"))).toBe(true);
  expect(retry(0, new ApiError(502, "INTERNAL", "x"))).toBe(true);
  expect(retry(5, new ApiError(503, "INTERNAL", "x"))).toBe(false);
  expect(retry(0, new ApiError(500, "INTERNAL", "x"))).toBe(true); // e.g. a database connect timeout
  expect(retry(4, new ApiError(500, "INTERNAL", "x"))).toBe(false);
  expect(retry(0, new ApiError(422, "SPLIT_INVALID", "x"))).toBe(false);
  expect(retry(3, new NetworkError(null))).toBe(true);
  expect(retry(20, new NetworkError(null))).toBe(false); // an awaited save can't spin forever
});

test("audit: a failed write keeps its message across a restart", () => {
  const one = setup();
  one.qc.getMutationCache().build(one.qc, { mutationKey: ["createExpense"] }, {
    context: undefined, data: undefined, failureCount: 1, failureReason: null, isPaused: false, submittedAt: 1,
    status: "error", variables: exp, error: new ApiError(422, "SPLIT_INVALID", "Shares don't add up"),
  });
  const opts = persistOptions({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  const state = JSON.parse(JSON.stringify(dehydrate(one.qc, opts.dehydrateOptions)));
  const two = new QueryClient();
  hydrate(two, state);
  expect(pendingWrite(two.getMutationCache().getAll()[0]!)?.failed).toBe("Shares don't add up");
});

test("audit: writes that failed only because the session expired are re-sent when the same user signs back in", async () => {
  const { qc, calls } = setup();
  qc.setQueryData(["me"], { id: "u1" });
  qc.getMutationCache().build(qc, { mutationKey: ["createExpense"] }, {
    context: undefined, data: undefined, failureCount: 1, failureReason: null, isPaused: false, submittedAt: 1,
    status: "error", variables: { ...exp, id: "e-1" }, error: { status: 401, code: "UNAUTHENTICATED", message: "Sign in" } as never,
  });
  await mutations.verifyCode.after(qc, { user: { id: "u1" } } as never);
  await new Promise((r) => setTimeout(r, 10));
  expect(calls.map((c) => JSON.parse(String(c.init.body)).id)).toEqual(["e-1"]);
});

test("audit: a queued write confirms without waiting for the lists to refetch", async () => {
  const { qc, api } = setup();
  let refetched = false;
  qc.invalidateQueries = (() => new Promise(() => { refetched = true; })) as never; // a refetch that never finishes
  const o = queuedOptions("createExpense", api, qc);
  await o.onSuccess({} as never, {} as never);
  expect(refetched).toBe(true);
});

test("B-116: a queued payment is listed with the id it is sent with (Settle up matches it to recordedPaymentIds)", async () => {
  const { qc } = setup();
  onlineManager.setOnline(false);
  const p = { groupId: "g", fromUserId: "a", toUserId: "b", amountMinor: "500", currencyCode: "USD", date: "2026-01-01" };
  await send(qc, "createPayment", { ...p, id: "p1" });
  await send(qc, "createPayment", p);
  const [given, made] = qc.getMutationCache().getAll();
  expect(pendingWrite(given!)).toMatchObject({ kind: "payment", id: "p1", groupId: "g", userIds: ["a", "b"], amountMinor: "500" });
  expect(pendingWrite(made!)?.id).toBe((made!.state.variables as { id: string }).id); // made on the device (withId)
  expect(pendingWrite(made!)?.id).toMatch(/^[0-9a-f-]{36}$/);
});
