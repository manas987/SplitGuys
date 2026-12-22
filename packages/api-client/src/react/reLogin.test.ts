// C3: signing back in after a 401 must not end in a login loop. Writes resent on sign-in carry the new token,
// and a 401 from a request that did not carry the current token does not sign the user out.
import { expect, test } from "bun:test";
import { MutationObserver, onlineManager, QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { mutationOptions } from "./mutations.ts";
import { persistOptions, queryDefaults, registerQueue, send } from "./offline.ts";

test("re-login: the resent write carries the new token and nobody is signed out", async () => {
  let stored: string | null = "OLD";
  const user = { id: "u1", name: "U", email: "u@x.dev", defaultCurrency: "USD" };
  const sent: string[] = [];
  let signOuts = 0;
  const api = createApi({
    baseUrl: "",
    getToken: async () => stored,
    onToken: async (t) => { await new Promise((r) => setTimeout(r, 20)); stored = t; },
    onUnauthorized: (tokenSent) => { if (stored === null || tokenSent === stored) { signOuts++; stored = null; } },
    fetch: (async (url: string, init: RequestInit) => {
      const auth = (init.headers as Record<string, string>).Authorization ?? "none";
      if (url.includes("/auth/verify")) return Response.json({ user, token: "NEW" });
      sent.push(auth);
      return auth === "Bearer NEW" ? Response.json({ id: "e1" }, { status: 201 })
        : Response.json({ error: { code: "UNAUTHENTICATED", message: "x" } }, { status: 401 });
    }) as typeof fetch,
  });
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, api);
  qc.setQueryData(["me"], user);
  // The session expired: the write gets a 401, which signs out (token cleared, cache kept).
  await new MutationObserver(qc, { mutationKey: ["createExpense"] }).mutate({ id: "e1" } as never).catch(() => {});
  expect(signOuts).toBe(1);
  // Signing back in as the same person resends it.
  await new MutationObserver(qc, mutationOptions("verifyCode", api, qc)).mutate({ email: "u@x.dev", code: "123456" } as never);
  await new Promise((r) => setTimeout(r, 100));
  expect(stored).toBe("NEW");
  expect(signOuts).toBe(1);
  expect(sent.at(-1)).toBe("Bearer NEW");
});

test("hunt #28/#30: same person signing back in keeps queued writes even when `me` is gone from the cache", async () => {
  const user = { id: "u1", name: "U", email: "u@x.dev", defaultCurrency: "USD" };
  const api = createApi({
    baseUrl: "",
    fetch: (async (url: string) => (url.includes("/auth/verify") ? Response.json({ user }) : new Promise(() => {}))) as typeof fetch,
  });
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, api);
  qc.setQueryData(["me"], user);
  onlineManager.setOnline(false);
  void send(qc, "createExpense", { id: "e1" } as never, false);
  qc.removeQueries({ queryKey: ["me"] }); // e.g. dropped after a failed refetch / restart
  onlineManager.setOnline(true);
  await new MutationObserver(qc, mutationOptions("verifyCode", api, qc)).mutate({ email: "u@x.dev", code: "123456" } as never);
  expect(qc.getMutationCache().getAll().some((m) => m.options.mutationKey?.[0] === "createExpense")).toBe(true);
});

test("hunt #30: a query whose refetch failed is still persisted with its data", () => {
  const q = { state: { status: "error", data: { a: 1 } } };
  expect(persistOptions(undefined as never).dehydrateOptions.shouldDehydrateQuery(q)).toBe(true);
});

test("hunt #29: a write queued by one person is never sent while someone else is signed in", async () => {
  const calls: string[] = [];
  const api = createApi({ baseUrl: "", fetch: (async (url: string) => (calls.push(url), Response.json({ id: "e1" }, { status: 201 }))) as typeof fetch });
  const qc = new QueryClient({ defaultOptions: queryDefaults });
  registerQueue(qc, api);
  qc.setQueryData(["me"], { id: "alice" });
  onlineManager.setOnline(false);
  void send(qc, "createExpense", { id: "e1" } as never, false);
  qc.setQueryData(["me"], { id: "bob" }); // bob signed in on this device
  onlineManager.setOnline(true);
  await qc.resumePausedMutations();
  expect(calls.filter((u) => u.includes("/expenses"))).toEqual([]);
});
