import type { Expense } from "@repo/api-client";
import { amountText } from "@/ui/amountFormat";

export const nameIn = (e: Pick<Expense, "users">, me: string) => (id: string) =>
  id === me ? "You" : (e.users.find((u) => u.id === id)?.name ?? "Someone");

export function expenseMeta(e: Expense, me: string): string {
  const name = nameIn(e, me);
  const amt = amountText(e.amountMinor, e.currencyCode);
  const payers = e.shares.filter((s) => BigInt(s.paidMinor) > 0n);
  if (e.isPayment) {
    const to = e.shares.find((s) => BigInt(s.owedMinor) > 0n)?.userId ?? "";
    const toName = to === me ? "you" : name(to);
    return `${name(payers[0]?.userId ?? "")} paid ${toName} ${amt}`;
  }
  return payers.length === 1 ? `${name(payers[0]!.userId)} paid ${amt}` : `${payers.length} people paid ${amt}`;
}

/** Payments are a third state: "settled" (shown in grey), never lent/borrowed. */
export function myNetWords(e: Pick<Expense, "myNetMinor" | "isPayment">): { label: string; minor: string } {
  const v = BigInt(e.myNetMinor);
  if (v === 0n) return { label: "not involved", minor: e.myNetMinor };
  return { label: e.isPayment ? "settled" : v > 0n ? "you lent" : "you borrowed", minor: e.myNetMinor };
}
