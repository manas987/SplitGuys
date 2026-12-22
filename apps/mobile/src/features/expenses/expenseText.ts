import { netLabel, payerText } from "@repo/core";
import type { Expense } from "@repo/api-client";
import { amountText } from "@/ui/amountFormat";

export const nameIn = (e: Pick<Expense, "users">, me: string) => (id: string) =>
  id === me ? "You" : (e.users.find((u) => u.id === id)?.name ?? "Someone");

export const expenseMeta = (e: Expense, me: string): string => `${payerText(e, me)} ${amountText(e.amountMinor, e.currencyCode)}`;

/** Payments are a third state: "settled" (shown in grey), never lent/borrowed. */
export function myNetWords(e: Pick<Expense, "myNetMinor" | "isPayment" | "shares">, me: string): { label: string; minor: string } {
  const involved = e.shares.some((s) => s.userId === me);
  return { label: netLabel(BigInt(e.myNetMinor), e.isPayment, involved), minor: e.myNetMinor };
}
