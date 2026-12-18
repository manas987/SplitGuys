// Pure display mappers. Sign convention everywhere: + = owed to me.
import { activityEffect, balanceTone, monthLabel } from "@repo/core";
import { isApiError, NetworkError, type Activity, type Debt, type Money } from "@repo/api-client";
import { amountText, type AmountTone } from "@/ui/amountFormat";

export function balanceWords(m: Money): string {
  const { tone, word } = balanceTone(m.amountMinor);
  return tone === "settled" ? word : `${word} ${amountText(m.amountMinor, m.currencyCode)}`;
}

export function debtText(d: Debt, me: string, nameOf: (id: string) => string): string {
  const amt = amountText(d.amountMinor, d.currencyCode);
  if (d.fromUserId === me) return `You owe ${nameOf(d.toUserId)} ${amt}`;
  if (d.toUserId === me) return `${nameOf(d.fromUserId)} owes you ${amt}`;
  return `${nameOf(d.fromUserId)} owes ${nameOf(d.toUserId)} ${amt}`;
}

/** Activity money line in one string: "You owe ₹50 more" (wording from core activityEffect). */
export function effectText({ type, myEffect: m }: Pick<Activity, "type" | "myEffect">): { text: string; tone: AmountTone } | null {
  const eff = m ? activityEffect(type, m.amountMinor) : null;
  if (!eff || !m) return null;
  const tone: AmountTone = type === "payment_created" ? "settled" : eff.tone;
  return { text: `${eff.word}${amountText(m.amountMinor, m.currencyCode)}${eff.after ?? ""}`, tone };
}

export function groupByMonth<T extends { date: string }>(rows: T[]): { title: string; data: T[] }[] {
  const out: { title: string; data: T[] }[] = [];
  for (const r of rows) {
    const title = monthLabel(r.date);
    if (out.at(-1)?.title === title) out.at(-1)!.data.push(r);
    else out.push({ title, data: [r] });
  }
  return out;
}

export function payerSummary(payer: string, me: string, nameOf: (id: string) => string): string {
  return `Paid by ${payer === me ? "you" : nameOf(payer)}`;
}

export function errorMessage(e: unknown): string | null {
  if (!e) return null;
  if (isApiError(e)) return e.message;
  if (e instanceof NetworkError) return "Can't reach the server. Check your connection.";
  return "Something went wrong";
}
