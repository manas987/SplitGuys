import { type GroupDebt, parseMoney } from "@repo/core";
import type { Debt, PaymentInputBody } from "@repo/api-client";

export const myDebts = (debts: Debt[], me: string, groupId: string): GroupDebt[] => [
  ...debts.filter((d) => d.fromUserId === me),
  ...debts.filter((d) => d.toUserId === me),
].map((d) => ({ groupId, ...d }));

export function paymentBody(d: GroupDebt, amount: string, date: string): { ok: true; body: PaymentInputBody } | { ok: false; error: string } {
  let minor = 0n;
  try {
    minor = parseMoney(amount.trim(), d.currencyCode);
  } catch {
    /* invalid → 0 → error below */
  }
  if (minor <= 0n) return { ok: false, error: "Enter a valid amount" };
  return { ok: true, body: { groupId: d.groupId, fromUserId: d.fromUserId, toUserId: d.toUserId, amountMinor: String(minor), currencyCode: d.currencyCode, date } };
}

/** The debt a deep link (group balances row) asked for, if it is still outstanding. */
export const pickDebt = <D extends Debt | GroupDebt>(debts: D[], p: { from?: string; to?: string; currency?: string }): D | null =>
  debts.find((d) => d.fromUserId === p.from && d.toUserId === p.to && d.currencyCode === p.currency) ?? null;
