// Query option factories (testable without rendering) + the hooks the apps use.
import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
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

export const useMe = () => useQuery(queries.me(useApi()));
export const useFriends = () => useQuery(queries.friends(useApi()));
export const useFriend = (userId: string) => useQuery(queries.friend(useApi(), userId));
export const useGroups = () => useQuery(queries.groups(useApi()));
export const useGroup = (groupId: string) => useQuery(queries.group(useApi(), groupId));
export const useExpense = (expenseId: string) => useQuery(queries.expense(useApi(), expenseId));
export const useComments = (expenseId: string) => useQuery(queries.comments(useApi(), expenseId));
export const useBalances = () => useQuery(queries.balances(useApi()));
export const useExpenses = (filter?: ExpenseFilter) => useInfiniteQuery(queries.expenses(useApi(), filter));
export const useActivity = () => useInfiniteQuery(queries.activity(useApi()));
