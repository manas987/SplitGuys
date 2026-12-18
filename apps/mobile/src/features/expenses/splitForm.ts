// Add/edit expense form state → wire body. Validation runs core's computeShares so the
// form rejects exactly what the server would (spec §4/§5). Money never goes through Number().
import { computeShares, formatMoney, parseMoney, SplitError, toDecimalString, type Share, type SplitErrorCode, type SplitInput } from "@repo/core";
import type { Expense, ExpenseInputBody } from "@repo/api-client";

export type SplitType = "equal" | "exact" | "percent" | "shares" | "adjustment";
export type ExpenseForm = {
  description: string;
  amount: string;
  currencyCode: string;
  category: string;
  date: string;
  details: string;
  groupId: string | null;
  people: string[];
  payer: string; // a userId, or "multi"
  payerAmounts: Record<string, string>;
  splitType: SplitType;
  included: string[]; // equal + adjustment participants
  values: Record<string, string>; // per-person input for exact/percent/shares/adjustment
};

type Init = { me: string; people: string[]; currencyCode: string; groupId: string | null; date: string };
export const newForm = ({ me, people, currencyCode, groupId, date }: Init): ExpenseForm => ({
  description: "", amount: "", currencyCode, category: "general", date, details: "", groupId, people,
  payer: me, payerAmounts: {}, splitType: "equal", included: people, values: {},
});

const MESSAGES: Record<SplitErrorCode, string> = {
  NO_PAYERS: "Who paid?",
  NO_PARTICIPANTS: "Pick at least one person",
  DUPLICATE_USER: "Someone is listed twice",
  NEGATIVE_AMOUNT: "Adjustments are larger than the total",
  PAYERS_SUM_MISMATCH: "Paid amounts must add up to the total",
  EXACT_SUM_MISMATCH: "Amounts must add up to the total",
  PERCENT_NOT_100: "Percentages must add up to 100%",
  ZERO_SHARES: "Give someone at least one share",
  ADJUSTMENT_EXCEEDS_TOTAL: "Adjustments are larger than the total",
  AMOUNT_OUT_OF_RANGE: "Enter a valid amount",
};

class Invalid extends Error {}
const fail = (m: string): never => {
  throw new Invalid(m);
};

/** "33.33" → 3333 basis points; "" → 0; null when invalid or > 100. */
export function parsePercent(s: string): number | null {
  if (s.trim() === "") return 0;
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(s.trim());
  const bp = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : NaN;
  return bp <= 10000 ? bp : null;
}

const money = (s: string, code: string) => {
  try {
    return parseMoney(s.trim() || "0", code);
  } catch {
    return fail("Check the amounts");
  }
};
const signedMoney = (s: string, code: string) => (s.trim().startsWith("-") ? -money(s.trim().slice(1), code) : money(s, code));
const EMPTY: Partial<Record<SplitType, string>> = {
  exact: "Amounts must add up to the total", percent: "Percentages must add up to 100%", shares: "Give someone at least one share",
};
const filled = (f: ExpenseForm) => {
  const ids = f.people.filter((id) => (f.values[id] ?? "").trim() !== "");
  return ids.length ? ids : fail(EMPTY[f.splitType] ?? "Pick at least one person");
};

function splitOf(f: ExpenseForm): SplitInput {
  const code = f.currencyCode;
  switch (f.splitType) {
    case "equal":
      return { type: "equal", userIds: f.included.length ? f.included : fail("Pick at least one person") };
    case "exact":
      return { type: "exact", entries: filled(f).map((userId) => ({ userId, amountMinor: money(f.values[userId]!, code) })) };
    case "percent":
      return {
        type: "percent",
        entries: filled(f).map((userId) => ({ userId, basisPoints: parsePercent(f.values[userId]!) ?? fail("Check the amounts") })),
      };
    case "shares": {
      const entries = filled(f).map((userId) => {
        const s = f.values[userId]!.trim();
        return { userId, shares: /^\d{1,4}$/.test(s) && Number(s) <= 1000 ? Number(s) : fail("Check the amounts") };
      });
      return { type: "shares", entries };
    }
    case "adjustment":
      return {
        type: "adjustment",
        entries: f.included.map((userId) => ({ userId, adjustmentMinor: signedMoney(f.values[userId] ?? "", code) })),
      };
  }
}

function wireSplit(s: SplitInput): ExpenseInputBody["split"] {
  switch (s.type) {
    case "equal":
    case "percent":
    case "shares":
      return s;
    case "exact":
      return { type: "exact", entries: s.entries.map((e) => ({ userId: e.userId, amountMinor: String(e.amountMinor) })) };
    case "adjustment":
      return { type: "adjustment", entries: s.entries.map((e) => ({ userId: e.userId, adjustmentMinor: String(e.adjustmentMinor) })) };
  }
}

type Result = { ok: true; body: ExpenseInputBody; shares: Share[] } | { ok: false; error: string };

export function buildExpenseInput(f: ExpenseForm): Result {
  try {
    if (!f.description.trim()) fail("Add a description");
    let amountMinor = 0n;
    try {
      amountMinor = parseMoney(f.amount.trim(), f.currencyCode);
    } catch {
      /* falls through to the > 0 check */
    }
    if (amountMinor <= 0n) fail("Enter a valid amount");
    if (!f.groupId && f.people.length < 2) fail("Pick a group or a friend to split with");
    const payers =
      f.payer === "multi"
        ? f.people.map((userId) => ({ userId, amountMinor: money(f.payerAmounts[userId] ?? "", f.currencyCode) })).filter((p) => p.amountMinor > 0n)
        : [{ userId: f.payer, amountMinor }];
    const split = splitOf(f);
    const shares = computeShares({ amountMinor, payers, split });
    const details = f.details.trim();
    return {
      ok: true,
      shares,
      body: {
        groupId: f.groupId, description: f.description.trim(), ...(details ? { details } : {}), category: f.category,
        currencyCode: f.currencyCode, amountMinor: String(amountMinor), date: f.date,
        payers: payers.map((p) => ({ userId: p.userId, amountMinor: String(p.amountMinor) })), split: wireSplit(split),
      },
    };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    if (e instanceof SplitError) return { ok: false, error: MESSAGES[e.code] };
    throw e;
  }
}

/** One-line summary under the amount: "$10.00 each · you get back $20.00". Null until the numbers add up. */
export function preview(f: ExpenseForm, me: string): string | null {
  const r = buildExpenseInput({ ...f, description: f.description || "-", groupId: f.groupId ?? "-" });
  if (!r.ok) return null;
  const owed = r.shares.filter((s) => s.owedMinor > 0n).map((s) => s.owedMinor);
  const each = f.splitType === "equal" && owed.length > 1 && owed.every((v) => v === owed[0]) ? `${formatMoney(owed[0]!, f.currencyCode)} each` : null;
  const mine = r.shares.find((s) => s.userId === me);
  const net = mine ? mine.paidMinor - mine.owedMinor : 0n;
  const you = net > 0n ? `you get back ${formatMoney(net, f.currencyCode)}` : net < 0n ? `you owe ${formatMoney(-net, f.currencyCode)}` : null;
  return [each, you].filter(Boolean).join(" · ") || null;
}

/** Running "X left" footer for the split sheet (exact/percent) and the multi-payer sheet. */
export function leftover(f: ExpenseForm, sheet: "split" | "payers"): { text: string; done: boolean } | null {
  try {
    if (sheet === "split" && f.splitType === "percent") {
      const left = 10000 - f.people.reduce((s, id) => s + (parsePercent(f.values[id] ?? "") ?? 0), 0);
      const pct = `${Math.abs(left) / 100}%`;
      return { text: left < 0 ? `${pct} over` : `${pct} left`, done: left === 0 };
    }
    const src = sheet === "payers" ? (f.payer === "multi" ? f.payerAmounts : null) : f.splitType === "exact" ? f.values : null;
    if (!src) return null;
    const total = parseMoney(f.amount.trim() || "0", f.currencyCode);
    const left = total - f.people.reduce((s, id) => s + money(src[id] ?? "", f.currencyCode), 0n);
    const text = formatMoney(left < 0n ? -left : left, f.currencyCode);
    return { text: left < 0n ? `${text} over` : `${text} left`, done: left === 0n };
  } catch {
    return null;
  }
}

const bpText = (bp: number) => String(bp / 100);

export function formFromExpense(e: Expense, people: string[]): ExpenseForm {
  const code = e.currencyCode;
  const dec = (s: string) => toDecimalString(BigInt(s), code);
  const f: ExpenseForm = {
    ...newForm({ me: "", people, currencyCode: code, groupId: e.groupId, date: e.date }),
    description: e.description, amount: dec(e.amountMinor), category: e.category, details: e.details ?? "",
  };
  const si = e.splitInput as { payers: { userId: string; amountMinor: string }[]; split: ExpenseInputBody["split"] } | null;
  if (!si) return { ...f, payer: e.shares.find((s) => BigInt(s.paidMinor) > 0n)?.userId ?? "" };
  if (si.payers.length === 1) f.payer = si.payers[0]!.userId;
  else {
    f.payer = "multi";
    f.payerAmounts = Object.fromEntries(si.payers.map((p) => [p.userId, dec(p.amountMinor)]));
  }
  const s = si.split;
  f.splitType = s.type;
  if (s.type === "equal") f.included = s.userIds;
  else if (s.type === "exact") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, dec(x.amountMinor)]));
  else if (s.type === "percent") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, bpText(x.basisPoints)]));
  else if (s.type === "shares") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, String(x.shares)]));
  else {
    f.included = s.entries.map((x) => x.userId);
    f.values = Object.fromEntries(s.entries.map((x) => [x.userId, dec(x.adjustmentMinor)]));
  }
  return f;
}
