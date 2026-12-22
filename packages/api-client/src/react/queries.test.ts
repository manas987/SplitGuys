import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { keys } from "../keys.ts";
import { fakeFetch, json } from "../testUtils.ts";
import { held, queries } from "./queries.ts";
import { NetworkError } from "../errors.ts";

function setup(body: unknown = {}) {
  const f = fakeFetch(() => json(200, body));
  return { ...f, api: createApi({ baseUrl: "", fetch: f.fetch }), qc: new QueryClient() };
}

describe("query options", () => {
  const cases: [string, (q: typeof queries, api: ReturnType<typeof createApi>) => any, readonly unknown[], string][] = [
    ["me", (q, a) => q.me(a), ["me"], "/api/me"],
    ["friends", (q, a) => q.friends(a), ["friends"], "/api/friends"],
    ["friend", (q, a) => q.friend(a, "u1"), ["friends", "u1"], "/api/friends/u1"],
    ["groups", (q, a) => q.groups(a), ["groups"], "/api/groups"],
    ["group", (q, a) => q.group(a, "g1"), ["groups", "g1"], "/api/groups/g1"],
    ["expense", (q, a) => q.expense(a, "e1"), ["expenses", "e1"], "/api/expenses/e1"],
    ["comments", (q, a) => q.comments(a, "e1"), ["expenses", "e1", "comments"], "/api/expenses/e1/comments"],
    ["balances", (q, a) => q.balances(a), ["balances"], "/api/balances"],
  ];
  for (const [name, make, key, url] of cases) {
    test(`${name}: key ${JSON.stringify(key)} → GET ${url}`, async () => {
      const { api, qc, calls } = setup({ ok: 1 });
      const opts = make(queries, api);
      expect(opts.queryKey).toEqual(key);
      expect(await qc.fetchQuery(opts)).toEqual({ ok: 1 });
      expect(calls[0]!.url).toBe(url);
      expect(calls[0]!.init.method).toBe("GET");
      expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal);
    });
  }

  test("expense keys nest under ['expenses'] so one invalidation covers lists, details, comments", () => {
    for (const k of [keys.expenseList({ groupId: "g" }), keys.expense("e"), keys.comments("e")])
      expect(k[0]).toBe("expenses");
    expect(keys.group("g")[0]).toBe("groups");
    expect(keys.friend("u")[0]).toBe("friends");
  });

  test("expenses: infinite, filter in key, cursor paging", async () => {
    let n = 0;
    const f = fakeFetch(() => json(200, { items: [n], nextCursor: n++ === 0 ? "c2" : null }));
    const api = createApi({ baseUrl: "", fetch: f.fetch });
    const qc = new QueryClient();
    const opts = queries.expenses(api, { groupId: "g1" });
    expect(opts.queryKey as unknown).toEqual(["expenses", "list", { groupId: "g1" }]);
    const data = await qc.fetchInfiniteQuery({ ...opts, pages: 2 });
    expect(data.pages.map((p) => p.items[0] as unknown)).toEqual([0, 1]);
    expect(f.calls.map((c) => c.url)).toEqual(["/api/expenses?groupId=g1", "/api/expenses?groupId=g1&cursor=c2"]);
    expect(opts.getNextPageParam(data.pages[1]!, data.pages, undefined, [])).toBeUndefined();
  });

  test("activity: infinite cursor paging", async () => {
    const f = fakeFetch(() => json(200, { items: [], nextCursor: null }));
    const api = createApi({ baseUrl: "", fetch: f.fetch });
    const opts = queries.activity(api);
    expect(opts.queryKey as unknown).toEqual(["activity"]);
    await new QueryClient().fetchInfiniteQuery(opts);
    expect(f.calls[0]!.url).toBe("/api/activity");
  });
});

test("spending walks every page (T-08) and returns all rows in one list", async () => {
  const pages: Record<string, unknown> = {
    "": { rows: [{ id: "1" }, { id: "2" }], nextCursor: "c1" },
    c1: { rows: [{ id: "3" }], nextCursor: null },
  };
  const f = fakeFetch(({ url }) => json(200, pages[new URL(url, "http://x").searchParams.get("cursor") ?? ""]));
  const api = createApi({ baseUrl: "", fetch: f.fetch });
  const out = await new QueryClient().fetchQuery(queries.spending(api));
  expect(out.rows.map((r) => r.id)).toEqual(["1", "2", "3"]);
  expect(f.calls.map((c) => c.url)).toEqual(["/api/me/spending", "/api/me/spending?cursor=c1"]);
});

test("hunt #31: held() keeps data over a failed refetch, but reports 403/404 and first-load errors", () => {
  const e = (status: number) => ({ status });
  expect(held({ data: [1], error: e(500), isError: true }).error).toBeNull();
  expect(held({ data: [1], error: e(404), isError: true }).error).toEqual(e(404));
  expect(held({ data: undefined, error: e(500), isError: true }).error).toEqual(e(500));
});

test("hunt #32: offline with nothing cached reports a network error instead of loading forever", () => {
  const paused = held({ data: undefined, error: null, isError: false, fetchStatus: "paused" as const });
  expect(paused.error).toBeInstanceOf(NetworkError);
  expect(paused).toMatchObject({ isError: true, isPending: false, status: "error" }); // screens check isPending first
  expect(held({ data: undefined, error: null, isError: false, fetchStatus: "fetching" as const }).error).toBeNull();
});
