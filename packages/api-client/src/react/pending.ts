// Adds the server hasn't confirmed yet, shaped as normal Expense rows (same split math as the server),
// so lists can show them in place with a "Saving" mark until the real row arrives.
import { computeShares } from "@repo/core";
import { ExpenseInput, ExpenseUpdate, PaymentInput } from "@repo/validator";
import type { Expense, PublicUser } from "@repo/validator/responses";
import { type Mutation, useMutationState } from "@tanstack/react-query";
import { failMessage, isFinalError } from "./offline.ts";
import { useFriends, useMe } from "./queries.ts";

export type PendingExpense = Expense & { pendingKey: number; failed?: string };

const str = (n: bigint) => String(n);

/** An unconfirmed add or edit as the row the server will return; null for anything else (see pendingDelete). */
export function pendingExpense(m: Mutation<any, any, any, any>, meId: string, users: PublicUser[] = []): PendingExpense | null {
  const name = m.options.mutationKey?.[0];
  const edit = name === "updateExpense";
  const v = edit ? { ...m.state.variables?.input, id: m.state.variables?.expenseId } : m.state.variables;
  if ((name !== "createExpense" && name !== "createPayment" && !edit) || !v?.id) return null;
  const payment = name === "createPayment";
  const i = payment ? PaymentInput.safeParse(v) : (edit ? ExpenseUpdate : ExpenseInput).safeParse(v);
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
    isPayment: payment, splitType: payment ? "payment" : (i.data as { split: { type: Expense["splitType"] } }).split.type, splitInput: payment ? null : { payers: v.payers, split: v.split },
    shares: shares.map((s) => ({ userId: s.userId, paidMinor: str(s.paidMinor), owedMinor: str(s.owedMinor) })),
    users: users.filter((u) => shares.some((s) => s.userId === u.id)),
    receipt: null, commentsCount: 0, myNetMinor: mine ? str(mine.paidMinor - mine.owedMinor) : "0",
    createdBy: meId, updatedBy: meId, createdAt: now, updatedAt: now, deletedAt: null, deletedBy: null,
    ...(m.state.status === "error" && { failed: failMessage(err) }),
  };
}

export type Change = { kind: "add" | "edit"; e: PendingExpense } | { kind: "delete"; id: string; pendingKey: number; failed?: string };

const failure = (m: Mutation<any, any, any, any>) =>
  m.state.status === "error" ? failMessage(m.state.error) : undefined;

/**
 * A list with my unconfirmed writes applied in place: adds inserted (newest date first, above same-day rows),
 * edits shown with their new values, deletes shown as deleted. Each such row carries pendingKey (+ failed).
 */
export function useWithPending(saved: Expense[], only: { groupId?: string; friendId?: string } = {}): (Expense | PendingExpense)[] {
  const me = useMe().data;
  const friends = useFriends().data ?? [];
  const changes = useMutationState({
    filters: { predicate: (m) => m.state.status === "pending" || m.state.status === "error" },
    select: (m): Change | null => {
      // Refused for good: show the server's row again (openable); the pending box lists it to dismiss (hunt #26).
      if (!me || (m.state.status === "error" && isFinalError(m.state.error))) return null;
      if (m.options.mutationKey?.[0] === "deleteExpense")
        return { kind: "delete", id: m.state.variables as string, pendingKey: m.mutationId, failed: failure(m) };
      const e = pendingExpense(m, me.id, [me, ...friends.map((f) => f.user)]);
      return e && { kind: m.options.mutationKey?.[0] === "updateExpense" ? "edit" : "add", e };
    },
  }).filter((c): c is Change => !!c);
  return applyPending(saved, changes, only);
}

/** Pure core of useWithPending. Edits and deletes also apply to adds still waiting to sync. */
export function applyPending(saved: Expense[], changes: Change[], only: { groupId?: string; friendId?: string } = {}): (Expense | PendingExpense)[] {
  const byId = new Map(saved.map((e) => [e.id, e]));
  const over = new Map<string, Expense | PendingExpense>();
  const adds = new Map<string, PendingExpense>();
  for (const c of changes) {
    if (c.kind === "delete") {
      const into = adds.has(c.id) ? adds : over;
      const old = into.get(c.id) ?? byId.get(c.id);
      if (old) into.set(c.id, { ...old, deletedAt: old.updatedAt, pendingKey: c.pendingKey, ...(c.failed && { failed: c.failed }) } as PendingExpense);
    } else if (c.kind === "edit") {
      const old = byId.get(c.e.id);
      if (adds.has(c.e.id)) adds.set(c.e.id, c.e);
      else if (old) over.set(c.e.id, { ...c.e, users: old.users, commentsCount: old.commentsCount, receipt: old.receipt, createdBy: old.createdBy, createdAt: old.createdAt });
    } else if (!byId.has(c.e.id)) {
      adds.set(c.e.id, c.e);
    }
  }
  const mine = [...adds.values()].filter((e) => (!only.groupId || e.groupId === only.groupId) && (!only.friendId || e.shares.some((s) => s.userId === only.friendId)));
  return [...mine.reverse(), ...saved.map((e) => over.get(e.id) ?? e)].sort((a, b) => b.date.localeCompare(a.date));
}


/**
 * The expense to open an edit on: the server copy with my latest unconfirmed edit applied, so a second edit made
 * before the first syncs builds on it instead of silently reverting it (hunt #27). Same version (`updatedAt`):
 * once the first lands, `rebaseEdits` moves the second onto the new version.
 */
export function useWithQueuedEdit<Q extends { data?: Expense }>(q: Q, expenseId: string | null | undefined): Q {
  const me = useMe().data;
  const queued = useMutationState({
    filters: {
      mutationKey: ["updateExpense"],
      predicate: (m) => (m.state.variables as { expenseId?: string } | undefined)?.expenseId === expenseId &&
        (m.state.status === "pending" || (m.state.status === "error" && !isFinalError(m.state.error))),
    },
    select: (m) => m,
  });
  const latest = queued.at(-1);
  const p = q.data && me && latest ? pendingExpense(latest, me.id, q.data.users) : null;
  if (!q.data || !p) return q;
  const { description, details, category, amountMinor, currencyCode, date, groupId, splitType, splitInput, shares } = p;
  return { ...q, data: { ...q.data, description, details, category, amountMinor, currencyCode, date, groupId, splitType, splitInput, shares } } as Q;
}

/**
 * A search over the merged list: saved rows are the server's matches; unsaved ones (pendingKey) are matched here on
 * description/details, so a search never hides a change still waiting to sync (hunt #35).
 */
export function searchPending<E extends { description: string; details: string | null; pendingKey?: number }>(rows: E[], q: string): E[] {
  const t = q.trim().toLowerCase();
  if (!t) return rows;
  return rows.filter((e) => e.pendingKey === undefined || `${e.description}\n${e.details ?? ""}`.toLowerCase().includes(t));
}
