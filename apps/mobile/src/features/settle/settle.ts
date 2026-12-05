import { parseMoney } from "@repo/core";
import type { Debt, Money, PaymentInputBody } from "@repo/api-client";

export const myDebts = (debts: Debt[], me: string): Debt[] => [
  ...debts.filter((d) => d.fromUserId === me),
  ...debts.filter((d) => d.toUserId === me),
];

export const friendDebts = (friendId: string, me: string, balances: Money[]): Debt[] =>
  balances.flatMap((m) => {
    const v = BigInt(m.amountMinor);
    if (v === 0n) return [];
    const [fromUserId, toUserId] = v > 0n ? [friendId, me] : [me, friendId];
    return [{ fromUserId, toUserId, currencyCode: m.currencyCode, amountMinor: String(v > 0n ? v : -v) }];
  });

export function paymentBody(
  d: Debt, amount: string, groupId: string | null, date: string,
): { ok: true; body: PaymentInputBody } | { ok: false; error: string } {
  let minor = 0n;
  try {
    minor = parseMoney(amount.trim(), d.currencyCode);
  } catch {
    /* invalid → 0 → error below */
  }
  if (minor <= 0n) return { ok: false, error: "Enter a valid amount" };
  return { ok: true, body: { groupId, fromUserId: d.fromUserId, toUserId: d.toUserId, amountMinor: String(minor), currencyCode: d.currencyCode, date } };
}

/** The debt a deep link (group balances row) asked for, if it is still outstanding. */
export const pickDebt = (debts: Debt[], p: { from?: string; to?: string; currency?: string }): Debt | null =>
  debts.find((d) => d.fromUserId === p.from && d.toUserId === p.to && d.currencyCode === p.currency) ?? null;
