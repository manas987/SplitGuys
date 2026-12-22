import { describe, expect, spyOn, test } from "bun:test";
import { MutationObserver, QueryClient, type QueryKey } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { fakeFetch, json } from "../testUtils.ts";
import {
  mutations, mutationOptions, useAuthStart, useDeleteAccount, useLogout, useUpdateGroup, useVerifyCode,
} from "./mutations.ts";
import { useCreateExpense } from "./offline.ts";

// spec §6: expense/payment → expenses, balances, groups (prefix covers ['groups', id]), friends, activity
const MONEY = [["expenses"], ["balances"], ["groups"], ["friends"], ["activity"]];
const exp = { groupId: "g", description: "d", currencyCode: "USD", amountMinor: "100", date: "2026-01-01",
  payers: [{ userId: "u", amountMinor: "100" }], split: { type: "equal" as const, userIds: ["u"] } };
const pay = { groupId: "g", fromUserId: "a", toUserId: "b", amountMinor: "100", currencyCode: "USD", date: "2026-01-01" };
const file = new Blob(["x"], { type: "image/png" });

type Name = keyof typeof mutations;
const cases: [Name, unknown, string, string, QueryKey[]][] = [
  ["updateMe", { name: "A" }, "PATCH", "/api/me", [["me"], ...MONEY]], // names show everywhere
  ["addFriend", { email: "b@x.io" }, "POST", "/api/friends", [["friends"], ["balances"], ["activity"]]],
  ["removeFriend", "u1", "DELETE", "/api/friends/u1", [["friends"], ["balances"], ["activity"]]],
  ["createGroup", { name: "T" }, "POST", "/api/groups", [["groups"], ["balances"], ["activity"]]],
  ["updateGroup", { groupId: "g1", input: { simplifyDebts: false } }, "PATCH", "/api/groups/g1", MONEY],
  ["deleteGroup", "g1", "DELETE", "/api/groups/g1", MONEY],
  ["restoreGroup", "g1", "POST", "/api/groups/g1/restore", MONEY],
  ["addMember", { groupId: "g1", input: { userId: "u1" } }, "POST", "/api/groups/g1/members", MONEY],
  ["removeMember", { groupId: "g1", userId: "u1" }, "DELETE", "/api/groups/g1/members/u1", MONEY],
  ["uploadGroupCover", { groupId: "g1", file }, "POST", "/api/groups/g1/cover", [["groups"], ["activity"]]],
  ["removeGroupCover", "g1", "DELETE", "/api/groups/g1/cover", [["groups"], ["activity"]]],
  ["groupInvite", { groupId: "g1" }, "POST", "/api/groups/g1/invite", []],
  ["groupInvite", { groupId: "g1", reset: true }, "PATCH", "/api/groups/g1/invite", []],
  ["joinGroup", "c1", "POST", "/api/invites/c1", [["groups"], ["balances"], ["friends"], ["activity"], ["invites"]]],
  ["createExpense", exp, "POST", "/api/expenses", MONEY],
  ["updateExpense", { expenseId: "e1", input: exp }, "PATCH", "/api/expenses/e1", MONEY],
  ["deleteExpense", "e1", "DELETE", "/api/expenses/e1", MONEY],
  ["restoreExpense", "e1", "POST", "/api/expenses/e1/restore", MONEY],
  ["createPayment", pay, "POST", "/api/payments", MONEY],
  ["previewSplitwise", "csv", "POST", "/api/import/splitwise/preview", []],
  ["importSplitwise", { csv: "csv", groupName: "G", people: [{ kind: "me" }] }, "POST", "/api/import/splitwise", MONEY],
  ["createComment", { expenseId: "e1", input: { content: "hi" } }, "POST", "/api/expenses/e1/comments", [["expenses"], ["activity"]]],
  ["deleteComment", "c1", "DELETE", "/api/comments/c1", [["expenses"]]],
  ["uploadReceipt", { expenseId: "e1", file }, "POST", "/api/expenses/e1/receipt", [["expenses"]]],
  ["deleteReceipt", "e1", "DELETE", "/api/expenses/e1/receipt", [["expenses"]]],
];

function setup(body: unknown = { user: { id: "u" } }) {
  const f = fakeFetch(() => json(200, body));
  const api = createApi({ baseUrl: "", fetch: f.fetch });
  const qc = new QueryClient();
  const invalidated: QueryKey[] = [];
  spyOn(qc, "invalidateQueries").mockImplementation(async (filters) => {
    invalidated.push(filters!.queryKey!);
  });
  const run = (name: Name, vars: unknown) =>
    new MutationObserver(qc, mutationOptions(name, api, qc) as any).mutate(vars as never);
  return { ...f, qc, invalidated, run };
}

describe("mutations", () => {
  test("every mutation is covered by this table", () => {
    const tested = new Set([...cases.map((c) => c[0]), "authStart", "verifyCode", "logout", "deleteAccount"]);
    expect(Object.keys(mutations).filter((n) => !tested.has(n))).toEqual([]);
  });

  for (const [name, vars, method, url, keys] of cases) {
    test(`${name} → ${method} ${url}, invalidates ${JSON.stringify(keys)}`, async () => {
      const { calls, invalidated, run } = setup();
      await run(name, vars);
      expect(calls).toHaveLength(1);
      expect(calls[0]!.init.method).toBe(method);
      expect(calls[0]!.url).toBe(url);
      expect(invalidated).toEqual(keys);
    });
  }

  test("no invalidation when the request fails", async () => {
    const f = fakeFetch(() => json(422, { error: { code: "SPLIT_INVALID", message: "x" } }));
    const api = createApi({ baseUrl: "", fetch: f.fetch });
    const qc = new QueryClient();
    const spy = spyOn(qc, "invalidateQueries");
    const obs = new MutationObserver(qc, mutationOptions("createExpense", api, qc));
    await expect(obs.mutate(exp)).rejects.toMatchObject({ code: "SPLIT_INVALID" });
    expect(spy).not.toHaveBeenCalled();
  });

  for (const [name, path] of [["verifyCode", "verify"]] as const) {
    test(`${name} clears the cache and seeds ['me'] with the returned user`, async () => {
      const { qc, calls, run } = setup({ user: { id: "u9" }, token: "t" });
      qc.setQueryData(["groups"], ["stale"]);
      await run(name, { email: "a@x.io", name: "A", code: "123456", client: "mobile" });
      expect(calls[0]!.url).toBe(`/api/auth/${path}`);
      expect(qc.getQueryData(["groups"])).toBeUndefined();
      expect(qc.getQueryData(["me"])).toEqual({ id: "u9" });
    });
  }

  test("verifyCode as the same user (after a 401) keeps writes queued offline; another user's sign-in drops them", async () => {
    for (const [prev, kept] of [["u9", 1], ["u1", 0]] as const) {
      const { qc, run } = setup({ user: { id: "u9" }, token: "t" });
      qc.setQueryData(["me"], { id: prev });
      qc.getMutationCache().build(qc, { mutationKey: ["createExpense"] });
      await run("verifyCode", { email: "a@x.io", name: "A", code: "123456", client: "mobile" });
      expect(qc.getMutationCache().getAll().filter((m) => m.options.mutationKey?.[0] === "createExpense")).toHaveLength(kept);
    }
  });

  for (const [name, path] of [["authStart", "start"]] as const) {
    test(`${name} → POST /api/auth/${path}, touches no cache`, async () => {
      const { qc, calls, invalidated, run } = setup({ newUser: true });
      qc.setQueryData(["me"], { id: "u" });
      await run(name, { email: "a@x.io", code: "123456" });
      expect(calls[0]!.url).toBe(`/api/auth/${path}`);
      expect(invalidated).toEqual([]);
      expect(qc.getQueryData(["me"])).toEqual({ id: "u" });
    });
  }

  test("logout → POST /api/auth/logout and clears the cache", async () => {
    const { qc, calls, run } = setup();
    qc.setQueryData(["me"], { id: "u" });
    await run("logout", undefined);
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url).toBe("/api/auth/logout");
    expect(qc.getQueryData(["me"])).toBeUndefined();
  });

});

describe("deleteAccount", () => {
  test("→ DELETE /api/me with the code and clears the cache", async () => {
    const { qc, calls, run } = setup();
    qc.setQueryData(["me"], { id: "u" });
    await run("deleteAccount", { code: "123456" });
    expect(calls[0]!.init.method).toBe("DELETE");
    expect(calls[0]!.url).toBe("/api/me");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ code: "123456" });
    expect(qc.getQueryData(["me"])).toBeUndefined();
  });
});

// Compile-time only (never called): hook variables are inferred from the endpoint signatures.
export function useTypeChecks() { // a "use…" name only so rules-of-hooks accepts it
  useCreateExpense().mutate(exp);
  // @ts-expect-error amountMinor must be a wire string
  useCreateExpense().mutate({ ...exp, amountMinor: 100n });
  useUpdateGroup().mutate({ groupId: "g", input: { name: "x" } });
  // @ts-expect-error missing groupId
  useUpdateGroup().mutate({ input: {} });
  useLogout().mutate();
  useAuthStart().mutate({ email: "a@x.io" });
  useVerifyCode().mutate({ email: "a@x.io", code: "123456" });
  // @ts-expect-error code required
  useVerifyCode().mutate({ email: "a@x.io" });
  useDeleteAccount().mutate({ code: "123456" });
  // @ts-expect-error code required
  useDeleteAccount().mutate({});
}
