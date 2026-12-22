// Display wording and avatars shared by web and mobile. Pure; money stays bigint/string.

/** "Mary Jane Watson" → "MW" (first + last word); "bob" → "B"; blank → "?". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = (p: string) => [...p][0]!; // code points: never half an emoji
  return (first(parts[0]!) + (parts.length > 1 ? first(parts.at(-1)!) : "")).toUpperCase();
}

/** Stable palette slot for an avatar (each app owns its palette of n colors). */
export function tintIndex(id: string, n: number): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % n;
}

export type Tone = "owed" | "owe" | "settled";

/** Sign convention everywhere: + = owed to me. */
export function balanceTone(amountMinor: string | bigint): { tone: Tone; word: string } {
  const v = BigInt(amountMinor);
  if (v > 0n) return { tone: "owed", word: "you are owed" };
  if (v < 0n) return { tone: "owe", word: "you owe" };
  return { tone: "settled", word: "settled up" };
}

export const nonZero = <T extends { amountMinor: string }>(ms: T[]): T[] => ms.filter((m) => BigInt(m.amountMinor) !== 0n);

/** Line under someone's name. Other people's emails are never shown (deleted users carry a placeholder). */
export function userMeta(u: { status: string }): string {
  return u.status === "deleted" ? "Account deleted" : u.status === "invited" ? "Invited" : "";
}

/** Label beside an expense row's amount. Payments are their own state ("settled"), never lent/borrowed. */
export function netLabel(net: bigint, isPayment: boolean, involved: boolean): string {
  if (!involved) return "not involved";
  if (net === 0n) return "you’re even";
  return isPayment ? "settled" : net > 0n ? "you lent" : "you borrowed";
}

type PaidLike = { isPayment: boolean; shares: { userId: string; paidMinor: string; owedMinor: string }[]; users: { id: string; name: string }[] };

/** Who paid, for an expense row: "You paid", "Alice paid", "2 people paid", or for a payment "Alice paid you". */
export function payerText(e: PaidLike, me: string): string {
  const name = (id: string | undefined, you = "You") => (id === me ? you : (e.users.find((u) => u.id === id)?.name ?? "Someone"));
  const payers = e.shares.filter((s) => BigInt(s.paidMinor) > 0n);
  if (e.isPayment) return `${name(payers[0]?.userId)} paid ${name(e.shares.find((s) => BigInt(s.owedMinor) > 0n)?.userId, "you")}`;
  return payers.length > 1 ? `${payers.length} people paid` : `${name(payers[0]?.userId)} paid`;
}
