import { byId } from "./allocate";
import { expenseDebts, netOf, pairwiseDebts, simplifyDebts } from "./debts";
import type { Debt, Minor, Money, Share } from "./types";

export type BalanceExpense = { currencyCode: string; shares: Share[] };
type Nets = Map<string, Minor>;

const add = (m: Nets, k: string, v: Minor) => m.set(k, (m.get(k) ?? 0n) + v);
const byCode = (a: { currencyCode: string }, b: { currencyCode: string }) => byId(a.currencyCode, b.currencyCode);

/** currency → user → net (paid − owed). Zero nets and empty currencies omitted. */
export function netByCurrency(expenses: BalanceExpense[]): Map<string, Nets> {
  const out = new Map<string, Nets>();
  for (const e of expenses) {
    const nets = out.get(e.currencyCode) ?? new Map();
    for (const [id, v] of netOf(e.shares)) add(nets, id, v);
    out.set(e.currencyCode, nets);
  }
  for (const [code, nets] of out) {
    for (const [id, v] of nets) if (v === 0n) nets.delete(id);
    if (nets.size === 0) out.delete(code);
  }
  return out;
}

/** friend → per-currency balance with me (+ = they owe me), from debts that involve me. */
export function debtBalances(debts: Debt[], meId: string): Map<string, Money[]> {
  const acc = new Map<string, Nets>(); // friend → currency → amount
  for (const d of debts) {
    const [friend, sign] = d.toUserId === meId ? [d.fromUserId, 1n] : d.fromUserId === meId ? [d.toUserId, -1n] : [];
    if (!friend) continue;
    const row = acc.get(friend) ?? new Map();
    add(row, d.currencyCode, sign! * d.amountMinor);
    acc.set(friend, row);
  }
  const out = new Map<string, Money[]>();
  for (const [friend, row] of acc) {
    const balances = [...row].filter(([, v]) => v !== 0n).map(([currencyCode, amountMinor]) => ({ currencyCode, amountMinor })).sort(byCode);
    if (balances.length) out.set(friend, balances);
  }
  return out;
}

/** friend → per-currency balance with me (+ = they owe me), from each expense's own debts (non-group). */
export const friendBalances = (expenses: BalanceExpense[], meId: string): Map<string, Money[]> =>
  debtBalances(expenses.flatMap((e) => pairwiseDebts(expenseDebts(e.shares, e.currencyCode))), meId);

/**
 * The debts a group can actually settle, per currency: the pairwise debts, except net (simplified) debts when
 * the group simplifies, when a pairwise debt involves someone no longer a member (it could never be paid), or
 * when everyone is at zero (nothing is owed). Leave/remove, account deletion, the payment cap and friend
 * balances all use this list, so what is shown is what can be paid.
 */
export function settleableDebts(expenses: BalanceExpense[], memberIds: string[], simplify: boolean): Debt[] {
  const nets = netByCurrency(expenses);
  const members = new Set(memberIds);
  const pairwise = pairwiseDebts(expenses.flatMap((e) => expenseDebts(e.shares, e.currencyCode)));
  return [...nets.keys()].sort(byId).flatMap((code) => {
    const own = pairwise.filter((d) => d.currencyCode === code);
    const leftOne = own.some((d) => !members.has(d.fromUserId) || !members.has(d.toUserId));
    return simplify || leftOne ? simplifyDebts(nets.get(code)!, code) : own;
  });
}

export function groupBalances(expenses: BalanceExpense[], memberIds: string[], simplify: boolean) {
  const nets = netByCurrency(expenses);
  const ids = new Set(memberIds);
  for (const n of nets.values()) for (const id of n.keys()) ids.add(id); // ex-members with a balance stay visible
  const codes = [...nets.keys()].sort(byId);
  const memberBalances = [...ids].sort(byId).map((userId) => ({
    userId,
    balances: codes.flatMap((currencyCode) => {
      const amountMinor = nets.get(currencyCode)!.get(userId);
      return amountMinor ? [{ currencyCode, amountMinor }] : [];
    }),
  }));
  const originalDebts = pairwiseDebts(expenses.flatMap((e) => expenseDebts(e.shares, e.currencyCode)));
  // The debts to settle (shown and payable), simplified or not: see settleableDebts.
  const simplifiedDebts = settleableDebts(expenses, memberIds, simplify);
  return { memberBalances, originalDebts, simplifiedDebts };
}

export function totals(friends: Map<string, Money[]>) {
  const acc = new Map<string, { owedToMeMinor: Minor; iOweMinor: Minor }>();
  for (const balances of friends.values()) {
    for (const { currencyCode, amountMinor } of balances) {
      const t = acc.get(currencyCode) ?? { owedToMeMinor: 0n, iOweMinor: 0n };
      if (amountMinor > 0n) t.owedToMeMinor += amountMinor;
      else t.iOweMinor -= amountMinor;
      acc.set(currencyCode, t);
    }
  }
  return [...acc]
    .map(([currencyCode, t]) => ({ currencyCode, ...t, netMinor: t.owedToMeMinor - t.iOweMinor }))
    .sort(byCode);
}
