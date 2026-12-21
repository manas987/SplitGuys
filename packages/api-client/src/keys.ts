// Query keys, centralised (spec §6). Hierarchical so a prefix invalidates everything below it:
// ['expenses'] covers lists, details and comments; ['groups'] covers list + details; same for friends.
import type { ExpenseListParams } from "./endpoints.ts";

export type ExpenseFilter = Pick<ExpenseListParams, "groupId" | "friendId" | "q">;

export const keys = {
  me: () => ["me"] as const,
  friends: () => ["friends"] as const,
  friend: (userId: string) => ["friends", userId] as const,
  groups: () => ["groups"] as const,
  group: (groupId: string) => ["groups", groupId] as const,
  expenses: () => ["expenses"] as const,
  expenseList: (filter: ExpenseFilter = {}) => ["expenses", "list", filter] as const,
  spending: () => ["expenses", "spending"] as const, // under ['expenses'] so every expense write refreshes it
  expense: (expenseId: string) => ["expenses", expenseId] as const,
  comments: (expenseId: string) => ["expenses", expenseId, "comments"] as const,
  balances: () => ["balances"] as const,
  activity: () => ["activity"] as const,
  fx: () => ["fx"] as const,
};
