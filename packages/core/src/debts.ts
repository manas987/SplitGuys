import { byId } from "./allocate";
import type { Debt, Minor, Share } from "./types";

/** paid − owed per user; zero nets dropped. */
export function netOf(shares: Share[]): Map<string, Minor> {
  const out = new Map<string, Minor>();
  for (const s of shares) out.set(s.userId, (out.get(s.userId) ?? 0n) + s.paidMinor - s.owedMinor);
  for (const [id, v] of out) if (v === 0n) out.delete(id);
  return out;
}

/** Largest |balance| first; ties → lowest userId. */
function pick(rows: [string, Minor][]): [string, Minor] | undefined {
  let best: [string, Minor] | undefined;
  for (const r of rows) if (!best || r[1] > best[1] || (r[1] === best[1] && byId(r[0], best[0]) < 0)) best = r;
  return best;
}

/** Greedy min-cash-flow: match the largest debtor with the largest creditor until all nets are zero. */
function settle(nets: Map<string, Minor>, currencyCode: string): Debt[] {
  let total = 0n;
  for (const v of nets.values()) total += v;
  if (total !== 0n) throw new Error(`nets for ${currencyCode} sum to ${total}, not 0`);

  // ponytail: O(n²) scan per transfer; fine for groups ≤ 50 members, use heaps if that grows.
  const credit = [...nets].filter(([, v]) => v > 0n);
  const debit = [...nets].filter(([, v]) => v < 0n).map(([id, v]): [string, Minor] => [id, -v]);
  const out: Debt[] = [];
  for (;;) {
    const c = pick(credit);
    const d = pick(debit);
    if (!c || !d) return out;
    const amountMinor = c[1] < d[1] ? c[1] : d[1];
    out.push({ fromUserId: d[0], toUserId: c[0], currencyCode, amountMinor });
    c[1] -= amountMinor;
    d[1] -= amountMinor;
    if (c[1] === 0n) credit.splice(credit.indexOf(c), 1);
    if (d[1] === 0n) debit.splice(debit.indexOf(d), 1);
  }
}

export const expenseDebts = (shares: Share[], currencyCode: string): Debt[] => settle(netOf(shares), currencyCode);

export const simplifyDebts = (nets: Map<string, Minor>, currencyCode: string): Debt[] => settle(nets, currencyCode);

/** Sum debts per unordered pair and currency, keeping one positive debt per pair. Sorted by currency, then ids. */
export function pairwiseDebts(debts: Debt[]): Debt[] {
  const acc = new Map<string, { lo: string; hi: string; currencyCode: string; net: Minor }>();
  for (const x of debts) {
    const flip = byId(x.fromUserId, x.toUserId) > 0;
    const [lo, hi] = flip ? [x.toUserId, x.fromUserId] : [x.fromUserId, x.toUserId];
    const key = JSON.stringify([x.currencyCode, lo, hi]);
    const row = acc.get(key) ?? { lo, hi, currencyCode: x.currencyCode, net: 0n };
    row.net += flip ? -x.amountMinor : x.amountMinor; // + means lo owes hi
    acc.set(key, row);
  }
  return [...acc.keys()]
    .sort()
    .map((k) => acc.get(k)!)
    .filter((r) => r.net !== 0n)
    .map(({ lo, hi, currencyCode, net }) =>
      net > 0n
        ? { fromUserId: lo, toUserId: hi, currencyCode, amountMinor: net }
        : { fromUserId: hi, toUserId: lo, currencyCode, amountMinor: -net },
    );
}

type WireMoney = { currencyCode: string; amountMinor: string };
export type GroupDebt = { groupId: string | null; fromUserId: string; toUserId: string; currencyCode: string; amountMinor: string };

/**
 * A friend's balances per group (+ = they owe me) as directed debts, each tagged with the group it lives in,
 * so a settle-up payment is recorded where the debt is (a non-group payment wouldn't clear a group debt).
 */
export const friendSettleDebts = (friendId: string, me: string, groups: { groupId: string | null; balances: WireMoney[] }[]): GroupDebt[] =>
  groups.flatMap((g) => g.balances.flatMap((m) => {
    const v = BigInt(m.amountMinor);
    if (v === 0n) return [];
    const [fromUserId, toUserId] = v > 0n ? [friendId, me] : [me, friendId];
    return [{ groupId: g.groupId, fromUserId, toUserId, currencyCode: m.currencyCode, amountMinor: String(v > 0n ? v : -v) }];
  }));
