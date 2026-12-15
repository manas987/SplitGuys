// Small add-expense form helpers (input sanitizing, mode switches, previews, dirty check).
import { computeShares, parseMoney } from "@repo/core";
import { buildExpenseInput, type ExpenseForm, type SplitType } from "./splitForm";

/** Accepts the edit only if it is still a plain decimal; "," is typed as ".". */
export function sanitizeAmount(next: string, prev: string): string {
  // digits plus maths ("10+20", "3 x 4", worked out on save by parseMoney); one dot per number
  const v = next.replace(/,/g, ".");
  return /^[\d.+\-*/()x×÷ ]*$/i.test(v) && v.split(/[^\d.]/).every((n) => /^\d*\.?\d*$/.test(n)) ? v : prev;
}

export function switchSplit(f: ExpenseForm, splitType: SplitType): ExpenseForm {
  const values = splitType === "shares" ? Object.fromEntries(f.people.map((id) => [id, "1"])) : {};
  return { ...f, splitType, values };
}

/** Each person's owed amount for the current split, or an empty map while the split is invalid. */
export function splitPreview(f: ExpenseForm): Map<string, bigint> {
  const r = buildExpenseInput({ ...f, description: f.description || "x", payer: f.people[0] ?? f.payer });
  if (!r.ok) return new Map();
  const amountMinor = parseMoney(f.amount.trim(), f.currencyCode);
  const s = r.body.split;
  const split =
    s.type === "exact" ? { ...s, entries: s.entries.map((e) => ({ userId: e.userId, amountMinor: BigInt(e.amountMinor) })) }
    : s.type === "adjustment" ? { ...s, entries: s.entries.map((e) => ({ userId: e.userId, adjustmentMinor: BigInt(e.adjustmentMinor) })) }
    : s;
  const shares = computeShares({ amountMinor, payers: [{ userId: r.body.payers[0]!.userId, amountMinor }], split });
  return new Map(shares.map((x) => [x.userId, BigInt(x.owedMinor)]));
}

export const isDirty = (base: ExpenseForm | null, f: ExpenseForm) => !!base && JSON.stringify(base) !== JSON.stringify(f);
