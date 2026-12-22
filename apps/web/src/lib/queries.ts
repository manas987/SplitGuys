"use client";
// Conditional variants of the shared hooks (the api-client hooks always run).
import { held, queries, useApi, useHeld } from "@repo/api-client/react";
import { useQuery } from "@tanstack/react-query";

export const useExpenseMaybe = (id: string | null | undefined) =>
  held(useQuery(useHeld({ ...queries.expense(useApi(), id ?? ""), enabled: Boolean(id) })));
export const useGroupMaybe = (id: string | null | undefined) =>
  held(useQuery(useHeld({ ...queries.group(useApi(), id ?? ""), enabled: Boolean(id) })));
export const useFriendMaybe = (id: string | null | undefined) =>
  held(useQuery(useHeld({ ...queries.friend(useApi(), id ?? ""), enabled: Boolean(id) })));
