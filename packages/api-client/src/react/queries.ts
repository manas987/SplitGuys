// Query option factories (testable without rendering) + the hooks the apps use.
import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { SpendingRow } from "@repo/validator/responses";
import { NetworkError } from "../errors.ts";
import type { Api } from "../endpoints.ts";
import { keys, type ExpenseFilter } from "../keys.ts";
import { useApi } from "./ApiProvider.tsx";

const nextCursor = (p: { nextCursor: string | null }) => p.nextCursor ?? undefined;

export const queries = {
  me: (api: Api) => queryOptions({ queryKey: keys.me(), queryFn: ({ signal }) => api.me.get(signal) }),
  friends: (api: Api) =>
    queryOptions({ queryKey: keys.friends(), queryFn: ({ signal }) => api.friends.list(signal) }),
  friend: (api: Api, userId: string) =>
    queryOptions({ queryKey: keys.friend(userId), queryFn: ({ signal }) => api.friends.get(userId, signal) }),
  groups: (api: Api) => queryOptions({ queryKey: keys.groups(), queryFn: ({ signal }) => api.groups.list(signal) }),
  group: (api: Api, groupId: string) =>
    queryOptions({ queryKey: keys.group(groupId), queryFn: ({ signal }) => api.groups.get(groupId, signal) }),
  expense: (api: Api, expenseId: string) =>
    queryOptions({ queryKey: keys.expense(expenseId), queryFn: ({ signal }) => api.expenses.get(expenseId, signal) }),
  comments: (api: Api, expenseId: string) =>
    queryOptions({
      queryKey: keys.comments(expenseId),
      queryFn: ({ signal }) => api.comments.list(expenseId, signal),
    }),
  // Rates move daily; refetch at most every 6h, and never fail loudly (callers fall back to per-currency).
  fx: (api: Api) => queryOptions({ queryKey: keys.fx(), queryFn: ({ signal }) => api.fx(signal), staleTime: 6 * 3600_000, retry: 1 }),
  invite: (api: Api, code: string) =>
    queryOptions({ queryKey: ["invites", code] as const, queryFn: ({ signal }) => api.invites.preview(code, signal), retry: false }),
  // Fetches every page: Spending aggregates on the device so its filters are instant and work offline.
  spending: (api: Api) =>
    queryOptions({
      queryKey: keys.spending(),
      queryFn: async ({ signal }) => {
        const rows: SpendingRow[] = [];
        let cursor: string | undefined;
        do {
          const p = await api.me.spending(cursor, signal);
          rows.push(...p.rows);
          cursor = p.nextCursor ?? undefined;
        } while (cursor);
        return { rows };
      },
    }),
  balances: (api: Api) =>
    queryOptions({ queryKey: keys.balances(), queryFn: ({ signal }) => api.balances.get(signal) }),
  expenses: (api: Api, filter: ExpenseFilter = {}) =>
    infiniteQueryOptions({
      queryKey: keys.expenseList(filter),
      queryFn: ({ pageParam, signal }) => api.expenses.list({ ...filter, cursor: pageParam }, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: nextCursor,
    }),
  activity: (api: Api) =>
    infiniteQueryOptions({
      queryKey: keys.activity(),
      queryFn: ({ pageParam, signal }) => api.activity.list({ cursor: pageParam }, signal),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: nextCursor,
    }),
};

const never = () => () => {};
/** False on the server and while this component hydrates server HTML; true otherwise (React Native never hydrates).
 *  Read per component, so it holds however late Next hydrates a given chunk of the page. */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
/** While hydrating, swap in a key nothing has (and don't fetch), so the hook is "pending" exactly as on the server,
 *  even if the cache was already restored from storage. The real key takes over on the next render. */
export function useHeld<T extends { queryKey: readonly unknown[] }>(o: T): T {
  return useHydrated() ? o : ({ ...o, queryKey: ["__hydrating", ...o.queryKey], enabled: false } as T);
}

/**
 * A failed refetch (or "load more") over data already on screen keeps showing that data: the error is only
 * reported when there is nothing to show, or when the thing is gone for me (403/404: removed, deleted). Hunt #31.
 */
export function held<Q extends { data: unknown; error: unknown; fetchStatus?: string }>(q: Q): Q {
  // Offline with nothing cached: the fetch waits for the network, so say so instead of loading forever (hunt #32).
  // It clears itself when the connection is back and the fetch runs.
  if (q.data === undefined && q.error === null && q.fetchStatus === "paused")
    return { ...q, error: new NetworkError("offline"), isError: true, isPending: false, isLoading: false, status: "error" } as Q;
  if (q.data === undefined || q.error === null) return q;
  const s = (q.error as { status?: number }).status;
  return s === 403 || s === 404 ? q : ({ ...q, error: null, isError: false } as Q);
}

export const useMe = () => held(useQuery(useHeld(queries.me(useApi()))));
export const useFriends = () => held(useQuery(useHeld(queries.friends(useApi()))));
export const useFriend = (userId: string) => held(useQuery(useHeld(queries.friend(useApi(), userId))));
export const useGroups = () => held(useQuery(useHeld(queries.groups(useApi()))));
export const useGroup = (groupId: string) => held(useQuery(useHeld(queries.group(useApi(), groupId))));
export const useExpense = (expenseId: string) => held(useQuery(useHeld(queries.expense(useApi(), expenseId))));
export const useComments = (expenseId: string) => held(useQuery(useHeld(queries.comments(useApi(), expenseId))));
export const useBalances = () => held(useQuery(useHeld(queries.balances(useApi()))));
export const useExpenses = (filter?: ExpenseFilter) => held(useInfiniteQuery(useHeld(queries.expenses(useApi(), filter))));
export const useActivity = () => held(useInfiniteQuery(useHeld(queries.activity(useApi()))));
export const useFx = () => held(useQuery(useHeld(queries.fx(useApi()))));
export const useSpending = () => held(useQuery(useHeld(queries.spending(useApi()))));
export const useInvitePreview = (code: string) => held(useQuery(useHeld(queries.invite(useApi(), code))));
