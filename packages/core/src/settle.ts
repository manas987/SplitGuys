// Settle-up and amount-typing helpers shared by web and mobile.
import { getCurrency } from "./currencies";
import { formatMoney, parseMoney } from "./money";
import type { Minor } from "./types";
import type { GroupDebt } from "./debts";

export type SettleResult = { ok: true; minor: Minor; rest: Minor } | { ok: false; error: string };

/** Partial payments are fine; paying more than is owed (an advance) is not. */
export function settleAmount(input: string, owed: Minor, code: string): SettleResult {
  let minor = 0n;
  try {
    minor = parseMoney(input.trim(), code);
  } catch {
    /* invalid → 0 → error below */
  }
  if (minor <= 0n) return { ok: false, error: "Enter a valid amount" };
  if (minor > owed) return { ok: false, error: `That's more than the ${formatMoney(owed, code)} owed` };
  return { ok: true, minor, rest: owed - minor };
}

/**
 * Accepts a keystroke only if the amount is still digits + maths ("10+20", "3 x 4"), one dot per number.
 * "," is a decimal mark for 2-decimal currencies (typed as "."). For 0- and 3-decimal ones (JPY, KWD) it stays
 * as typed and `parseMoney` decides once the number is complete: "1,000" is 1000, "1,5" is 1.5 (hunt #8). Turning
 * it into "." at the keystroke made "1,000" typed key by key 1.000 (review).
 */
export function sanitizeAmountInput(next: string, prev: string, code?: string): string {
  const keepComma = code !== undefined && getCurrency(code).decimals !== 2;
  const v = keepComma ? next : next.replace(/,/g, ".");
  const num = (n: string) => /^\d*\.?\d*$/.test(n) || (keepComma && /^[\d,]*$/.test(n));
  return /^[\d.,+\-*/()x×÷ ]*$/i.test(v) && v.split(/[^\d.,]/).every(num) ? v : prev;
}

type DebtLike = { fromUserId: string; toUserId: string };

/** Debts I owe first, then ones owed to me (stable otherwise). */
export const mineFirst = <D extends DebtLike>(debts: D[], me: string): D[] =>
  [...debts.filter((d) => d.fromUserId === me), ...debts.filter((d) => d.fromUserId !== me)];

/** What I can settle in a group: its debts (simplified only if the group says so) that involve me, mine first. */
export function groupSettleDebts<D extends DebtLike>(
  g: { id: string; simplifyDebts: boolean; simplifiedDebts: D[]; originalDebts: D[] },
  me: string,
): (D & { groupId: string })[] {
  const mine = g.simplifiedDebts.filter((d) => d.fromUserId === me || d.toUserId === me);
  return mineFirst(mine, me).map((d) => ({ groupId: g.id, ...d }));
}

type Identified = DebtLike & { groupId: string | null; currencyCode: string };
export const debtKey = (d: Identified) => `${d.groupId}|${d.fromUserId}|${d.toUserId}|${d.currencyCode}`;

/**
 * The debt being settled, from live data. Once chosen (`key`) it is only ever that one: `gone` means it was
 * paid meanwhile, never a silent switch to someone else. Nothing chosen: the preset (groupId null = any), else the first.
 */
export function selectDebt<D extends Identified>(
  debts: D[], key: string | null, preset?: { from: string; to: string; currency: string; groupId?: string | null } | null,
): { key: string | null; debt: D | null; gone: boolean } {
  const debt = key
    ? debts.find((d) => debtKey(d) === key)
    : preset
      ? debts.find((d) => d.fromUserId === preset.from && d.toUserId === preset.to && d.currencyCode === preset.currency && (!preset.groupId || d.groupId === preset.groupId))
      : debts[0];
  return { key: key ?? (debt ? debtKey(debt) : null), debt: debt ?? null, gone: !debt && !!(key || preset) };
}

/** A queued payment, as the "Waiting to sync" list has it: userIds = [from, to]; id = the id it is sent with. */
type PendingPay = { id?: string; groupId?: string | null; userIds: string[]; currencyCode?: string; amountMinor?: string; failed?: string };

/** Comes off `d`: still sending (not failed), not one the server already has, and for exactly this debt. */
const takesOff = (p: PendingPay, d: GroupDebt, recorded: Set<string>) =>
  !p.failed && !(p.id && recorded.has(p.id.toLowerCase())) && (p.groupId ?? null) === d.groupId &&
  p.userIds[0] === d.fromUserId && p.userIds[1] === d.toUserId && p.currencyCode === d.currencyCode;

/**
 * Debts less the payments still waiting to sync, so Settle up can't record the same debt twice while offline
 * (hunt #6). A debt paid in full drops out. A failed payment (it won't be recorded unless retried) doesn't count,
 * nor one in `recorded`: the `recordedPaymentIds` of the response these debts came from. The server read them before
 * the balances, so they're in them already: a payment whose reply was lost isn't counted twice (B-116).
 * Ids are compared lowercased, as the server stores them.
 */
export function minusPending<D extends GroupDebt>(debts: D[], pending: PendingPay[], recorded: readonly string[] = []): D[] {
  const has = new Set(recorded);
  return debts.flatMap((d) => {
    const paid = pending.filter((p) => takesOff(p, d, has)).reduce((a, p) => a + BigInt(p.amountMinor ?? "0"), 0n);
    const left = BigInt(d.amountMinor) - paid;
    return left > 0n ? [{ ...d, amountMinor: String(left) }] : [];
  });
}

/** How many queued payments `minusPending` takes off these debts (Settle up's "still waiting to sync" note). */
export function countPending(debts: GroupDebt[], pending: PendingPay[], recorded: readonly string[] = []): number {
  const has = new Set(recorded);
  return pending.filter((p) => debts.some((d) => takesOff(p, d, has))).length;
}
