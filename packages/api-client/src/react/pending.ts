// Adds the server hasn't confirmed yet, shaped as normal Expense rows (same split math as the server),
// so lists can show them in place with a "Saving" mark until the real row arrives.
import { computeShares } from "@repo/core";
import { ExpenseInput, PaymentInput } from "@repo/validator";
import type { Expense, PublicUser } from "@repo/validator/responses";
import { type Mutation, useMutationState } from "@tanstack/react-query";
import { useFriends, useMe } from "./queries.ts";

export type PendingExpense = Expense & { pendingKey: number; failed?: string };

const str = (n: bigint) => String(n);

/** null for anything that isn't a pending/failed expense or payment create. */
export function pendingExpense(m: Mutation<any, any, any, any>, meId: string, users: PublicUser[] = []): PendingExpense | null {
  const name = m.options.mutationKey?.[0];
  const v = m.state.variables;
  if ((name !== "createExpense" && name !== "createPayment") || !v?.id) return null;
  const payment = name === "createPayment";
  const i = payment ? PaymentInput.safeParse(v) : ExpenseInput.safeParse(v);
  if (!i.success) return null;
  let shares: { userId: string; paidMinor: bigint; owedMinor: bigint }[];
  if ("fromUserId" in i.data) {
    const p = i.data;
    shares = [{ userId: p.fromUserId, paidMinor: p.amountMinor, owedMinor: 0n }, { userId: p.toUserId, paidMinor: 0n, owedMinor: p.amountMinor }];
  } else {
    try {
      shares = computeShares(i.data);
    } catch {
      return null;
    }
  }
  const mine = shares.find((s) => s.userId === meId);
  const now = new Date(m.state.submittedAt || Date.now()).toISOString();
  const e = i.data as Partial<{ description: string; category: string; details: string }>;
  const err = m.state.error;
  return {
    id: v.id, pendingKey: m.mutationId,
    groupId: i.data.groupId, description: e.description ?? "Payment", details: e.details ?? null, category: e.category ?? "general",
    amountMinor: str(i.data.amountMinor), currencyCode: i.data.currencyCode, date: i.data.date,
    isPayment: payment, splitType: payment ? "payment" : (i.data as { split: { type: Expense["splitType"] } }).split.type, splitInput: null,
    shares: shares.map((s) => ({ userId: s.userId, paidMinor: str(s.paidMinor), owedMinor: str(s.owedMinor) })),
    users: users.filter((u) => shares.some((s) => s.userId === u.id)),
    receipt: null, commentsCount: 0, myNetMinor: mine ? str(mine.paidMinor - mine.owedMinor) : "0",
    createdBy: meId, updatedBy: meId, createdAt: now, updatedAt: now, deletedAt: null, deletedBy: null,
    ...(m.state.status === "error" && { failed: err instanceof Error ? err.message : "Couldn't save" }),
  };
}

/** Pending adds for a list (group, friend, or all), newest first. Names come from me + my friends. */
export function usePendingExpenses(only: { groupId?: string; friendId?: string } = {}): PendingExpense[] {
  const me = useMe().data;
  const friends = useFriends().data ?? [];
  const all = useMutationState({
    filters: { predicate: (m) => m.state.status === "pending" || m.state.status === "error" },
    select: (m) => (me ? pendingExpense(m, me.id, [me, ...friends.map((f) => f.user)]) : null),
  });
  return all
    .filter((e): e is PendingExpense => !!e)
    .filter((e) => (!only.groupId || e.groupId === only.groupId) && (!only.friendId || e.shares.some((s) => s.userId === only.friendId)))
    .reverse();
}
