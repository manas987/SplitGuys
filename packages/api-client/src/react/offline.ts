// Offline-first: the query cache and queued writes live in device storage (localStorage / AsyncStorage).
// Reads come from the cache instantly and are refreshed on start, on reconnect and on live-sync pings.
// Money writes made offline are paused, persisted, and replayed in order once back online.
import {
  type DefaultOptions, type Mutation, MutationObserver, onlineManager, type QueryClient, type UseMutationOptions,
  useMutation, useMutationState, useQueryClient,
} from "@tanstack/react-query";
import type { Expense } from "@repo/validator/responses";
import { useSyncExternalStore } from "react";
import { useHydrated } from "./queries.ts";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { type PersistedClient, removeOldestQuery } from "@tanstack/react-query-persist-client";
import { keys } from "../keys.ts";
import type { Api, ExpenseInputBody, ExpenseUpdateBody, PaymentInputBody } from "../endpoints.ts";
import { ApiError, isApiError, NetworkError } from "../errors.ts";
import { useApi } from "./ApiProvider.tsx";
import { mutationOptions, mutations, type Mutations } from "./mutations.ts";

const WEEK = 7 * 24 * 3600_000;
/** Bump when a cached response shape changes, so devices drop their old cache. */
export const CACHE_VERSION = "1";

export const queryDefaults: DefaultOptions = {
  queries: {
    staleTime: Infinity, // fresh until something says otherwise: a live-sync ping, app start, or reconnect
    gcTime: WEEK,
    refetchOnWindowFocus: "always", // safety net when a ping is missed or realtime is off (web tab focus; no-op on RN)
    refetchOnReconnect: "always",
    networkMode: "offlineFirst",
    retry: (n, e) => n < 1 && !(isApiError(e) && e.status < 500),
  },
};

export const QUEUED = ["createExpense", "updateExpense", "deleteExpense", "createPayment", "createComment"] as const;
export type Queued = (typeof QUEUED)[number];
const isQueued = (k: unknown): k is Queued => QUEUED.includes(k as Queued);

type Vars<N extends Queued> = Parameters<Mutations[N]["fn"]>[1];
type Data<N extends Queued> = Awaited<ReturnType<Mutations[N]["fn"]>>;

/** Creates get their id on the device, before any pause, so a replay can never make a duplicate. */
export function withId<N extends Queued>(name: N, v: Vars<N>): Vars<N> {
  const id = () => globalThis.crypto.randomUUID();
  if (name === "createExpense" || name === "createPayment") {
    const b = v as ExpenseInputBody | PaymentInputBody;
    return { ...b, id: b.id ?? id() } as Vars<N>;
  }
  if (name === "createComment") {
    const c = v as Vars<"createComment">;
    return { ...c, input: { ...c.input, id: c.input.id ?? id() } } as Vars<N>;
  }
  return v;
}

// Server-side blips worth another go (500: e.g. a database connect timeout). Every queued write is safe to repeat.
const TRANSIENT = new Set([500, 502, 503, 504]);

/**
 * The server refused it for good (4xx other than 429): retrying sends the same thing and fails again.
 * Such a write leaves the lists (the server's own row shows again) and waits in the pending box to be dismissed.
 * Read from `status`, which survives a restart (the error is then a plain object).
 */
export const isFinalError = (e: unknown) => {
  const s = (e as { status?: unknown } | null)?.status;
  return typeof s === "number" && s >= 400 && s < 500 && s !== 429;
};

/** A failed write's message; ApiError.message is not enumerable, so after a restart it's a plain object. */
export const failMessage = (e: unknown) => (e as { message?: unknown } | null)?.message as string | undefined || "Couldn't save";

/** One serial lane ("sync" scope) so a comment on an expense created offline waits for that expense. */
export const queuedOptions = <N extends Queued>(name: N, api: Api, qc: QueryClient) => ({
  ...mutationOptions(name, api, qc),
  // A write still retrying when its owner signed out must never go out as whoever signs in next (hunt #29).
  mutationFn: (vars: Vars<N>, ctx?: { meta?: Record<string, unknown> }) => {
    const owner = ctx?.meta?.owner as string | undefined;
    const me = qc.getQueryData<{ id: string }>(keys.me())?.id;
    if (owner && me && me !== owner) return Promise.reject(new ApiError(401, "UNAUTHENTICATED", "Signed out"));
    return mutationOptions(name, api, qc).mutationFn(vars as never);
  },
  // Confirmed once the server says so: refreshing the lists happens after, so a dropped connection
  // mid-refetch can't leave a saved write "pending" (and replayed after a restart).
  onSuccess: (data: Data<N>, vars: Vars<N>) => {
    if (name === "updateExpense") {
      const saved = data as Expense;
      qc.setQueryData(keys.expense(saved.id), saved); // reopening before the refetch lands starts from this version
      rebaseEdits(qc, vars as Vars<"updateExpense">, saved);
    }
    void mutations[name].after(qc, data as never);
  },
  // A stale edit is final (409 is never retried): refresh, so reopening shows the other person's version.
  onError: (e: Error) => void (isApiError(e, "STALE_EDIT") && mutations[name].after(qc, undefined as never)),
  mutationKey: [name],
  scope: { id: "sync" },
  gcTime: Infinity, // a failed write stays listed (and persisted) until retried or dismissed
  // Waits out a dropped connection, a rate limit (429) or a server blip (500, 502-504); never retries a real error.
  // Capped so an awaited save can't spin forever (it then shows as failed, with retry).
  retry: (n: number, e: Error) =>
    (e instanceof NetworkError && n < 12) || (isApiError(e) && (e.status === 429 || (TRANSIENT.has(e.status) && n < 4))),
  retryDelay: (n: number, e: Error) =>
    isApiError(e) && e.retryAfterSec ? e.retryAfterSec * 1000 : Math.min(1000 * 2 ** n, 30_000), // React Query's default backoff
});

/** My later edits of the same expense, made on the same version, now build on what I just saved (not a conflict). */
function rebaseEdits(qc: QueryClient, sent: Vars<"updateExpense">, saved: Expense) {
  for (const m of qc.getMutationCache().getAll()) {
    const v = m.state.variables as Vars<"updateExpense"> | undefined;
    if (m.options.mutationKey?.[0] !== "updateExpense" || m.state.status !== "pending" || v === sent) continue;
    // In place: a paused write already holds this object.
    if (v?.expenseId === sent.expenseId && v.input.baseUpdatedAt === sent.input.baseUpdatedAt) v.input.baseUpdatedAt = saved.updatedAt;
  }
}

/** Calls `show` when any edit (queued or not) loses to someone else's newer one. Returns the unsubscribe. */
export const watchConflicts = (qc: QueryClient, show: (message: string) => void) =>
  qc.getMutationCache().subscribe((e) => {
    if (e.type === "updated" && e.action.type === "error" && isApiError(e.action.error, "STALE_EDIT")) show(e.action.error.message);
  });

/** Who queued a write: stored on it (and persisted), so signing back in can tell it is theirs without `me`. */
const ownerMeta = (qc: QueryClient) => ({ owner: qc.getQueryData<{ id: string }>(keys.me())?.id });

/** Writes restored from storage after a restart only carry their key: this tells them what to run. */
export function registerQueue(qc: QueryClient, api: Api): void {
  for (const n of QUEUED) qc.setMutationDefaults([n], queuedOptions(n, api, qc) as never);
}

/**
 * Runs a queueable write outside any component. Not waiting (always when offline): resolves null at once
 * so the form can close; the write shows in the pending list until the server confirms (or as failed).
 * Waiting: resolves with the server response.
 */
export function send<N extends Queued>(qc: QueryClient, name: N, vars: Vars<N>, wait = onlineManager.isOnline()): Promise<Data<N> | null> {
  const run = new MutationObserver(qc, { mutationKey: [name], meta: ownerMeta(qc) }).mutate(withId(name, vars) as never) as Promise<Data<N>>;
  if (wait) return run;
  run.catch(() => {}); // a rejected write stays in the pending list as failed
  return Promise.resolve(null);
}

type Callbacks<R> = { onSuccess?: (r: R | null) => void; onError?: (e: Error) => void; onSettled?: () => void };

/** Like useMutation, but offline the write is queued and `null` means "saved on this device, syncing later". */
function useQueued<N extends Queued>(name: N) {
  const api = useApi();
  const qc = useQueryClient();
  const m = useMutation({ ...queuedOptions(name, api, qc), meta: ownerMeta(qc) } as unknown as UseMutationOptions<Data<N>, Error, Vars<N>>);
  const mutateAsync = (v: Vars<N>): Promise<Data<N> | null> =>
    onlineManager.isOnline() ? m.mutateAsync(withId(name, v)) : send(qc, name, v);
  const mutate = (v: Vars<N>, o: Callbacks<Data<N>> = {}) =>
    void mutateAsync(v).then((r) => o.onSuccess?.(r), (e: Error) => o.onError?.(e)).finally(() => o.onSettled?.())
      .catch((e: unknown) => console.error(e)); // a throwing callback must not become an unhandled rejection
  /** Fire and forget: the UI moves on at once and the pending list shows it until the server confirms. */
  const fire = (v: Vars<N>) => void send(qc, name, v, false);
  return { ...m, mutate, mutateAsync, fire };
}

export const useCreateExpense = () => useQueued("createExpense");
export const useUpdateExpense = () => useQueued("updateExpense");
export const useDeleteExpense = () => useQueued("deleteExpense");
export const useCreatePayment = () => useQueued("createPayment");
export const useCreateComment = () => useQueued("createComment");

export type PendingWrite = {
  key: number;
  kind: "expense" | "edit" | "delete" | "payment" | "comment";
  description: string;
  amountMinor?: string;
  currencyCode?: string;
  groupId?: string | null;
  userIds: string[];
  failed?: string; // the server rejected it: shown until dismissed
  final?: boolean; // rejected for good (isFinalError): dismiss only, a retry can't work
  id?: string; // payments: the id it is sent with (Settle up skips it once the server lists it, B-116)
};

const people = (b: ExpenseInputBody | ExpenseUpdateBody) => [
  ...new Set([...b.payers.map((p) => p.userId), ...(b.split.type === "equal" ? b.split.userIds : b.split.entries.map((e) => e.userId))]),
];
const money = (b: ExpenseInputBody | ExpenseUpdateBody) =>
  ({ description: b.description, amountMinor: String(b.amountMinor), currencyCode: b.currencyCode, groupId: b.groupId, userIds: people(b) });

/** What we know about an expense from the cache, so a delete or comment can say which one and where it belongs. */
export type ExpenseInfo = { description: string; groupId: string | null; userIds: string[] };
type Lookup = (expenseId: string) => ExpenseInfo | undefined;

/** Finds an expense in the cached lists and details, or in a create still waiting to sync. */
export const cachedExpense = (qc: QueryClient): Lookup => (id) => {
  for (const [, d] of qc.getQueriesData<any>({ queryKey: ["expenses"] })) {
    const e = d?.id === id ? d : d?.pages?.flatMap((p: { items: any[] }) => p.items).find((x: any) => x.id === id);
    if (e) return { description: e.description, groupId: e.groupId, userIds: e.shares.map((s: { userId: string }) => s.userId) };
  }
  const add = qc.getMutationCache().getAll().find((m) => m.options.mutationKey?.[0] === "createExpense" && (m.state.variables as ExpenseInputBody)?.id === id);
  return add && money(add.state.variables as ExpenseInputBody);
};

/** What a waiting write looks like in the "Waiting to sync" list; null for anything not queueable. */
export function pendingWrite(m: Mutation<any, any, any, any>, lookup: Lookup = () => undefined): PendingWrite | null {
  const name = m.options.mutationKey?.[0];
  const v = m.state.variables;
  const key = m.mutationId;
  if (!isQueued(name) || v === undefined) return null;
  const w = describe(name, v, key, lookup);
  const e = m.state.error;
  return m.state.status === "error" ? { ...w, failed: failMessage(e), final: isFinalError(e) } : w;
}

function describe(name: Queued, v: any, key: number, lookup: Lookup): PendingWrite {
  switch (name) {
    case "createExpense": return { key, kind: "expense", ...money(v) };
    case "updateExpense": return { key, kind: "edit", ...money(v.input) };
    case "deleteExpense": {
      const e = lookup(v);
      return { key, kind: "delete", description: e ? `Delete “${e.description}”` : "Delete an expense", groupId: e?.groupId, userIds: e?.userIds ?? [] };
    }
    case "createComment": {
      const e = lookup(v.expenseId);
      return { key, kind: "comment", description: `Comment: ${v.input.content}`, groupId: e?.groupId, userIds: e?.userIds ?? [] };
    }
    case "createPayment": {
      const p = v as PaymentInputBody;
      return { key, kind: "payment", id: p.id, description: "Payment", amountMinor: String(p.amountMinor), currencyCode: p.currencyCode, groupId: p.groupId, userIds: [p.fromUserId, p.toUserId] };
    }
  }
}

/** Queued writes not yet confirmed by the server, optionally only those touching a group or a friend. */
export function usePendingWrites(only: { groupId?: string; friendId?: string } = {}): PendingWrite[] {
  const hydrated = useHydrated(); // queued writes come from storage: none on the server, so none while hydrating
  const qc = useQueryClient();
  const all = useMutationState({ filters: { predicate: (m) => m.state.status === "pending" || m.state.status === "error" }, select: (m) => pendingWrite(m, cachedExpense(qc)) });
  return !hydrated ? [] : all.filter((w): w is PendingWrite =>
    !!w && (!only.groupId || w.groupId === only.groupId) && (!only.friendId || w.userIds.includes(only.friendId)));
}

/** Sends a failed write again (same vars, so the same client id: the server can't make a duplicate). */
export const retryWrite = (qc: QueryClient, key: number) => {
  const m = qc.getMutationCache().getAll().find((x) => x.mutationId === key);
  const name = m?.options.mutationKey?.[0];
  if (!m || !isQueued(name)) return;
  qc.getMutationCache().remove(m);
  void send(qc, name, m.state.variables as never, false);
};

/** Drops a failed write from the pending list. */
export const dismissWrite = (qc: QueryClient, key: number) => {
  const m = qc.getMutationCache().getAll().find((x) => x.mutationId === key);
  if (m) qc.getMutationCache().remove(m);
};

type Storage = Parameters<typeof createAsyncStoragePersister>[0]["storage"];

/**
 * For PersistQueryClientProvider: successful reads, and queueable writes the server hasn't confirmed
 * (paused offline, still retrying because the server is unreachable, or failed so they can be retried).
 */
/** Storage key of the persisted cache; sign-out deletes it right away (the throttled write may not have run). */
export const CACHE_KEY = "splitguys-cache";
export const persistOptions = (storage: Storage) => {
  const persister = createAsyncStoragePersister({ storage, key: CACHE_KEY, throttleTime: 1000, retry: removeOldestQuery });
  // A CACHE_VERSION bump or a long time away drops cached reads, never queued writes.
  // A write cut off mid-send (app killed) comes back paused, so onRestored resumes it (same id: no duplicate).
  const restoreClient = async (): Promise<PersistedClient | undefined> => {
    const c = await persister.restoreClient();
    if (!c) return c;
    const stale = c.buster !== CACHE_VERSION || Date.now() - c.timestamp > WEEK;
    const mutations = c.clientState.mutations.map((m) => (m.state.status === "pending" ? { ...m, state: { ...m.state, isPaused: true } } : m));
    // A read kept after a failed refetch comes back as plain cached data, not as an error screen.
    const queries = c.clientState.queries.map((q) =>
      q.state.status === "error" && q.state.data !== undefined ? { ...q, state: { ...q.state, status: "success" as const, error: null, fetchFailureReason: null } } : q);
    return { buster: CACHE_VERSION, timestamp: stale ? Date.now() : c.timestamp, clientState: { mutations, queries: stale ? [] : queries } };
  };
  return {
    persister: { ...persister, restoreClient },
    maxAge: WEEK,
    buster: CACHE_VERSION,
    dehydrateOptions: {
      // Anything with data, even if its last refetch failed: an error must not wipe the offline copy (hunt #30).
      shouldDehydrateQuery: (q: { state: { status: string; data?: unknown } }) => q.state.data !== undefined,
      shouldDehydrateMutation: (m: Mutation<any, any, any, any>) =>
        isQueued(m.options.mutationKey?.[0]) && (m.state.status === "pending" || m.state.status === "error"),
    },
  };
};

/** Live online/offline state (onlineManager: browser events on web, NetInfo on mobile). */
export const useOnline = () =>
  useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline(), () => true);

/** After the cache is restored: replay queued writes and refresh everything once (the "pull on start"). */
export function onRestored(qc: QueryClient): void {
  void qc.resumePausedMutations();
  void qc.invalidateQueries();
}
