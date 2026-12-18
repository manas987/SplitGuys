import { type GroupDebt, settleAmount } from "@repo/core";
import type { Debt, PaymentInputBody } from "@repo/api-client";

export function paymentBody(d: GroupDebt, amount: string, date: string): { ok: true; body: PaymentInputBody; rest: bigint } | { ok: false; error: string } {
  const r = settleAmount(amount, BigInt(d.amountMinor), d.currencyCode);
  if (!r.ok) return r;
  return { ok: true, rest: r.rest, body: { groupId: d.groupId, fromUserId: d.fromUserId, toUserId: d.toUserId, amountMinor: String(r.minor), currencyCode: d.currencyCode, date } };
}

/** The debt a deep link (group balances row) asked for, if it is still outstanding. */
export const pickDebt = <D extends Debt | GroupDebt>(debts: D[], p: { from?: string; to?: string; currency?: string }): D | null =>
  debts.find((d) => d.fromUserId === p.from && d.toUserId === p.to && d.currencyCode === p.currency) ?? null;
