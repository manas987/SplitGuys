import { describe, expect, test } from "bun:test";
import { createApi, type Api, type ExpenseListParams, type PageParams } from "./endpoints.ts";
import { fakeFetch, headersOf, json } from "./testUtils.ts";

const G = "11111111-1111-4111-8111-111111111111";
const U = "22222222-2222-4222-8222-222222222222";
const E = "33333333-3333-4333-8333-333333333333";
const C = "44444444-4444-4444-8444-444444444444";

const expense = {
  groupId: G,
  description: "Hotel",
  currencyCode: "INR",
  amountMinor: "900000",
  date: "2026-12-01",
  payers: [{ userId: U, amountMinor: "900000" }],
  split: { type: "equal" as const, userIds: [U] },
};
const payment = {
  groupId: null,
  fromUserId: U,
  toUserId: G,
  amountMinor: "30000",
  currencyCode: "USD",
  date: "2026-12-01",
};

// [label, call, method, path (after /api), JSON body sent]
const cases: [string, (api: Api) => Promise<unknown>, string, string, unknown?][] = [
  ["auth.start", (a) => a.auth.start({ email: "a@x.io" }), "POST", "/auth/start", { email: "a@x.io" }],
  ["auth.verify", (a) => a.auth.verify({ email: "a@x.io", code: "123456", name: "A", client: "mobile" }), "POST", "/auth/verify", { email: "a@x.io", code: "123456", name: "A", client: "mobile" }],
  ["auth.logout", (a) => a.auth.logout(), "POST", "/auth/logout"],
  ["me.delete", (a) => a.me.delete({ code: "123456" }), "DELETE", "/me", { code: "123456" }],
  ["me.get", (a) => a.me.get(), "GET", "/me"],
  ["me.update", (a) => a.me.update({ defaultCurrency: "EUR" }), "PATCH", "/me", { defaultCurrency: "EUR" }],
  ["friends.list", (a) => a.friends.list(), "GET", "/friends"],
  ["friends.add", (a) => a.friends.add({ email: "b@x.io", name: "B" }), "POST", "/friends", { email: "b@x.io", name: "B" }],
  ["friends.get", (a) => a.friends.get(U), "GET", `/friends/${U}`],
  ["friends.remove", (a) => a.friends.remove(U), "DELETE", `/friends/${U}`],
  ["groups.list", (a) => a.groups.list(), "GET", "/groups"],
  ["groups.create", (a) => a.groups.create({ name: "Trip", memberIds: [U] }), "POST", "/groups", { name: "Trip", memberIds: [U] }],
  ["groups.get", (a) => a.groups.get(G), "GET", `/groups/${G}`],
  ["groups.update", (a) => a.groups.update(G, { simplifyDebts: false }), "PATCH", `/groups/${G}`, { simplifyDebts: false }],
  ["groups.remove", (a) => a.groups.remove(G), "DELETE", `/groups/${G}`],
  ["groups.restore", (a) => a.groups.restore(G), "POST", `/groups/${G}/restore`],
  ["groups.addMember", (a) => a.groups.addMember(G, { email: "e@x.io", name: "E" }), "POST", `/groups/${G}/members`, { email: "e@x.io", name: "E" }],
  ["groups.removeMember", (a) => a.groups.removeMember(G, U), "DELETE", `/groups/${G}/members/${U}`],
  ["expenses.list (all)", (a) => a.expenses.list(), "GET", "/expenses"],
  ["expenses.list (group, paged)", (a) => a.expenses.list({ groupId: G, cursor: "abc", limit: 10 }), "GET", `/expenses?groupId=${G}&cursor=abc&limit=10`],
  ["expenses.list (search)", (a) => a.expenses.list({ q: "50% pizza" }), "GET", "/expenses?q=50%25%20pizza"],
  ["expenses.create", (a) => a.expenses.create(expense), "POST", "/expenses", expense],
  ["expenses.get", (a) => a.expenses.get(E), "GET", `/expenses/${E}`],
  ["expenses.update", (a) => a.expenses.update(E, expense), "PATCH", `/expenses/${E}`, expense],
  ["expenses.remove", (a) => a.expenses.remove(E), "DELETE", `/expenses/${E}`],
  ["expenses.restore", (a) => a.expenses.restore(E), "POST", `/expenses/${E}/restore`],
  ["payments.create", (a) => a.payments.create(payment), "POST", "/payments", payment],
  ["comments.list", (a) => a.comments.list(E), "GET", `/expenses/${E}/comments`],
  ["comments.create", (a) => a.comments.create(E, { content: "hi" }), "POST", `/expenses/${E}/comments`, { content: "hi" }],
  ["comments.remove", (a) => a.comments.remove(C), "DELETE", `/comments/${C}`],
  ["receipts.remove", (a) => a.receipts.remove(E), "DELETE", `/expenses/${E}/receipt`],
  ["groups.removeCover", (a) => a.groups.removeCover(G), "DELETE", `/groups/${G}/cover`],
  ["balances.get", (a) => a.balances.get(), "GET", "/balances"],
  ["activity.list", (a) => a.activity.list({ cursor: "c1" }), "GET", "/activity?cursor=c1"],
  ["health", (a) => a.health(), "GET", "/health"],
];

function setup() {
  const f = fakeFetch(() => json(200, { ok: true }));
  return { ...f, api: createApi({ baseUrl: "http://h", fetch: f.fetch, getToken: () => "t" }) };
}

describe("createApi endpoints (spec §5)", () => {
  for (const [label, call, method, path, body] of cases) {
    test(`${label} → ${method} ${path}`, async () => {
      const { api, calls } = setup();
      await call(api);
      expect(calls).toHaveLength(1);
      const c = calls[0]!;
      expect(c.init.method).toBe(method);
      expect(c.url).toBe(`http://h/api${path}`);
      expect(headersOf(c).get("authorization")).toBe("Bearer t");
      if (body === undefined) expect(c.init.body).toBeUndefined();
      else {
        expect(JSON.parse(String(c.init.body))).toEqual(body);
        expect(headersOf(c).get("content-type")).toBe("application/json");
      }
    });
  }

  test("ids are path-encoded", async () => {
    const { api, calls } = setup();
    await api.expenses.get("a/../b");
    expect(calls[0]!.url).toBe("http://h/api/expenses/a%2F..%2Fb");
  });

  test("receipts.upload sends multipart FormData with field `file`", async () => {
    const { api, calls } = setup();
    const file = new Blob(["jpeg"], { type: "image/jpeg" });
    await api.receipts.upload(E, file);
    const c = calls[0]!;
    expect(c.init.method).toBe("POST");
    expect(c.url).toBe(`http://h/api/expenses/${E}/receipt`);
    expect(c.init.body).toBeInstanceOf(FormData);
    expect((c.init.body as FormData).get("file")).toBeInstanceOf(Blob);
    expect(headersOf(c).get("content-type")).toBeNull();
  });

  test("groups.uploadCover sends multipart field `file` to the group's cover", async () => {
    const { api, calls } = setup();
    await api.groups.uploadCover(G, new Blob(["png"], { type: "image/png" }));
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.url).toBe(`http://h/api/groups/${G}/cover`);
    expect((calls[0]!.init.body as FormData).get("file")).toBeInstanceOf(Blob);
  });

  test("receipts.upload accepts a React Native file descriptor {uri,name,type}", async () => {
    const { api, calls } = setup();
    const appended: unknown[] = [];
    const orig = FormData.prototype.append;
    FormData.prototype.append = function (k: string, v: unknown) {
      appended.push([k, v]);
    } as typeof orig;
    try {
      await api.receipts.upload(E, { uri: "file:///r.jpg", name: "r.jpg", type: "image/jpeg" });
    } finally {
      FormData.prototype.append = orig;
    }
    expect(appended).toEqual([["file", { uri: "file:///r.jpg", name: "r.jpg", type: "image/jpeg" }]]);
    expect(calls[0]!.init.body).toBeInstanceOf(FormData);
  });

  test("receipts.url makes server receipt urls absolute for <img>/expo-image", () => {
    expect(setup().api.receipts.url("/api/receipts/r1")).toBe("http://h/api/receipts/r1");
  });

  test("returns parsed response body with money as strings", async () => {
    const f = fakeFetch(() => json(200, { totals: [{ currencyCode: "USD", netMinor: "-1500" }] }));
    const api = createApi({ baseUrl: "", fetch: f.fetch });
    const res = await api.balances.get();
    expect(res.totals[0]!.netMinor).toBe("-1500");
  });
});

// Compile-time only (never called): request types are the wire shapes, money as strings.
export function _typeChecks(api: Api) {
  // @ts-expect-error bigint is not accepted on the wire
  void api.expenses.create({ ...expense, amountMinor: 900000n });
  // @ts-expect-error number is not accepted on the wire
  void api.payments.create({ ...payment, amountMinor: 30000 });
  // @ts-expect-error unknown field type
  void api.groups.update(G, { simplifyDebts: "yes" });
}

// Compile-time: page `limit` is a number on the wire (z.coerce input would otherwise be `unknown`).
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
export const _limitIsNumber: Equal<PageParams["limit"], number | undefined> = true;
export const _expenseLimitIsNumber: Equal<ExpenseListParams["limit"], number | undefined> = true;
export function _limitChecks(api: Api) {
  // @ts-expect-error limit must be a number
  void api.activity.list({ limit: "10" });
  // @ts-expect-error limit must be a number
  void api.expenses.list({ limit: {} });
}
