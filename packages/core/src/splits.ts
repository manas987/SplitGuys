import { allocate, byId } from "./allocate";
import { MAX_AMOUNT_MINOR, SplitError } from "./errors";
import type { ExpenseCalcInput, Minor, Share } from "./types";

type Owed = Map<string, Minor>;
const sum = (xs: Minor[]) => xs.reduce((s, x) => s + x, 0n);

function assertUnique(ids: string[]) {
  if (new Set(ids).size !== ids.length) throw new SplitError("DUPLICATE_USER");
}
function assertAmount(amount: Minor) {
  if (amount <= 0n || amount > MAX_AMOUNT_MINOR) throw new SplitError("AMOUNT_OUT_OF_RANGE");
}

export const splitEqual = (total: Minor, userIds: string[]): Owed =>
  allocate(total, userIds.map((userId) => ({ userId, weight: 1 })));

export function splitExact(total: Minor, entries: { userId: string; amountMinor: Minor }[]): Owed {
  if (entries.some((e) => e.amountMinor < 0n)) throw new SplitError("NEGATIVE_AMOUNT");
  if (sum(entries.map((e) => e.amountMinor)) !== total) throw new SplitError("EXACT_SUM_MISMATCH");
  return new Map(entries.map((e) => [e.userId, e.amountMinor]));
}

export function splitPercent(total: Minor, entries: { userId: string; basisPoints: number }[]): Owed {
  if (entries.reduce((s, e) => s + e.basisPoints, 0) !== 10000) throw new SplitError("PERCENT_NOT_100");
  return allocate(total, entries.map((e) => ({ userId: e.userId, weight: e.basisPoints })));
}

export const splitShares = (total: Minor, entries: { userId: string; shares: number }[]): Owed =>
  allocate(total, entries.map((e) => ({ userId: e.userId, weight: e.shares })));

export function splitAdjustment(total: Minor, entries: { userId: string; adjustmentMinor: Minor }[]): Owed {
  const rest = total - sum(entries.map((e) => e.adjustmentMinor));
  if (rest < 0n) throw new SplitError("ADJUSTMENT_EXCEEDS_TOTAL");
  const base = splitEqual(rest, entries.map((e) => e.userId));
  const out: Owed = new Map();
  for (const e of entries) {
    const owed = base.get(e.userId)! + e.adjustmentMinor;
    if (owed < 0n) throw new SplitError("NEGATIVE_AMOUNT");
    out.set(e.userId, owed);
  }
  return out;
}

function owedFor({ amountMinor: total, split }: ExpenseCalcInput): Owed {
  const ids = split.type === "equal" ? split.userIds : split.entries.map((e) => e.userId);
  if (ids.length === 0) throw new SplitError("NO_PARTICIPANTS");
  assertUnique(ids);
  switch (split.type) {
    case "equal": return splitEqual(total, split.userIds);
    case "exact": return splitExact(total, split.entries);
    case "percent": return splitPercent(total, split.entries);
    case "shares": return splitShares(total, split.entries);
    case "adjustment": return splitAdjustment(total, split.entries);
  }
}

/** Validates an expense and returns one Share per involved user, sorted by userId. Σpaid = Σowed = amount. */
export function computeShares(input: ExpenseCalcInput): Share[] {
  const { amountMinor, payers } = input;
  assertAmount(amountMinor);
  assertUnique(payers.map((p) => p.userId));
  if (payers.some((p) => p.amountMinor < 0n)) throw new SplitError("NEGATIVE_AMOUNT");
  if (!payers.some((p) => p.amountMinor > 0n)) throw new SplitError("NO_PAYERS");
  if (sum(payers.map((p) => p.amountMinor)) !== amountMinor) throw new SplitError("PAYERS_SUM_MISMATCH");

  const owed = owedFor(input);
  if (![...owed.values()].some((v) => v > 0n)) throw new SplitError("NO_PARTICIPANTS");

  const paid = new Map(payers.map((p) => [p.userId, p.amountMinor]));
  return [...new Set([...paid.keys(), ...owed.keys()])]
    .sort(byId)
    .map((userId) => ({ userId, paidMinor: paid.get(userId) ?? 0n, owedMinor: owed.get(userId) ?? 0n }))
    .filter((s) => s.paidMinor > 0n || s.owedMinor > 0n);
}

export function paymentShares(fromUserId: string, toUserId: string, amountMinor: Minor): Share[] {
  if (fromUserId === toUserId) throw new SplitError("DUPLICATE_USER");
  assertAmount(amountMinor);
  return [
    { userId: fromUserId, paidMinor: amountMinor, owedMinor: 0n },
    { userId: toUserId, paidMinor: 0n, owedMinor: amountMinor },
  ];
}
