// Add/edit expense form state → wire body, shared by web and mobile. Validation runs computeShares so the
// form rejects exactly what the server would. Money never goes through Number(). One payer per expense.
import { formatMoney, parseMoney, toDecimalString } from "./money";
import { computeShares } from "./splits";
import { SplitError, type SplitErrorCode } from "./errors";
import type { Share, SplitInput, SplitType } from "./types";

export type ExpenseForm = {
  description: string;
  amount: string;
  currencyCode: string;
  category: string;
  date: string;
  details: string;
  groupId: string | null;
  /** Everyone who can be in the split (group members, or me + picked friends). */
  people: string[];
  payer: string;
  splitType: SplitType;
  /** equal + adjustment participants (toggles). */
  included: string[];
  /** Per-person raw input for exact/percent/shares/adjustment. Blank = left out (exact/percent/shares). */
  values: Record<string, string>;
  /** Editing: `updatedAt` of the version the form was opened on (409 if it changed since). */
  baseUpdatedAt?: string;
  /** Editing a several-payer (imported) expense: sent back as is while the money fields are untouched. */
  kept?: { money: string; payers: ExpenseBody["payers"]; split: WireSplit };
};

/** Wire split (money as strings), as the API takes it. */
export type WireSplit =
  | { type: "equal"; userIds: string[] }
  | { type: "exact"; entries: { userId: string; amountMinor: string }[] }
  | { type: "percent"; entries: { userId: string; basisPoints: number }[] }
  | { type: "shares"; entries: { userId: string; shares: number }[] }
  | { type: "adjustment"; entries: { userId: string; adjustmentMinor: string }[] };
export type ExpenseBody = {
  groupId: string | null; description: string; details?: string; category: string; currencyCode: string;
  amountMinor: string; date: string; payers: { userId: string; amountMinor: string }[]; split: WireSplit;
  baseUpdatedAt?: string;
};
/** The parts of a stored expense the form reads back. */
export type ExpenseLike = {
  groupId: string | null; description: string; details: string | null; category: string; amountMinor: string;
  currencyCode: string; date: string; shares: { userId: string; paidMinor: string; owedMinor: string }[];
  splitInput: { payers: { userId: string; amountMinor: string }[]; split: WireSplit } | null;
  updatedAt?: string;
};

type Init = { me: string; people: string[]; currencyCode: string; groupId: string | null; date: string };
export const newForm = ({ me, people, currencyCode, groupId, date }: Init): ExpenseForm => ({
  description: "", amount: "", currencyCode, category: "general", date, details: "", groupId, people,
  payer: me, splitType: "equal", included: people, values: {},
});

export type FormErrorCode = SplitErrorCode | "DESCRIPTION" | "AMOUNT" | "INVALID_NUMBER" | "NO_ONE_ELSE";
const MESSAGES: Record<FormErrorCode, string> = {
  DESCRIPTION: "Add a description",
  AMOUNT: "Enter a valid amount",
  INVALID_NUMBER: "Check the amounts",
  NO_ONE_ELSE: "Pick a group, or split it with a friend and include yourself",
  NO_PAYERS: "Who paid?",
  NO_PARTICIPANTS: "Pick at least one person",
  DUPLICATE_USER: "Someone is listed twice",
  NEGATIVE_AMOUNT: "Adjustments are larger than the total",
  PAYERS_SUM_MISMATCH: "The payer must cover the total",
  EXACT_SUM_MISMATCH: "Amounts must add up to the total",
  PERCENT_NOT_100: "Percentages must add up to 100%",
  ZERO_SHARES: "Give someone at least one share",
  ADJUSTMENT_EXCEEDS_TOTAL: "Adjustments are larger than the total",
  AMOUNT_OUT_OF_RANGE: "Enter a valid amount",
};
/** Message for a form or server (SPLIT_INVALID reason) error code. */
export const formErrorMessage = (code: string) => MESSAGES[code as FormErrorCode] ?? "Something is off with this split";

class Invalid extends Error {
  constructor(readonly code: FormErrorCode) {
    super(code);
  }
}
const fail = (code: FormErrorCode): never => {
  throw new Invalid(code);
};

/** "33.33" → 3333 basis points; "" → 0; "33." → 3300 (mid-typing); null when invalid or > 100. */
export function parsePercent(s: string): number | null {
  if (s.trim() === "") return 0;
  const m = /^(?=\.?\d)(\d{0,3})(?:\.(\d{0,2}))?$/.exec(s.trim()); // ".5" is 0.5% (hunt #8)
  const bp = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : NaN;
  return bp <= 10000 ? bp : null;
}
/** 3333 → "33.33", 5000 → "50", 2550 → "25.5". */
const percentText = (bp: number) => {
  const frac = String(bp % 100).padStart(2, "0").replace(/0$/, "");
  return bp % 100 ? `${Math.floor(bp / 100)}.${frac}` : String(bp / 100);
};

const money = (s: string, code: string) => {
  try {
    return parseMoney(s.trim() || "0", code);
  } catch {
    return fail("INVALID_NUMBER");
  }
};
// A leading "-" negates a plain number only: "-5+2" would otherwise read as -(5+2).
const signedMoney = (s: string, code: string) => {
  const t = s.trim().replace(/^\+\s*/, ""); // "+5" (the field's own placeholder shape) is 5 (hunt #8)
  if (!t.startsWith("-")) return money(t, code);
  return /^-\s*\d*\.?\d*$/.test(t) ? -money(t.slice(1), code) : fail("INVALID_NUMBER");
};
const EMPTY: Partial<Record<SplitType, FormErrorCode>> = { exact: "EXACT_SUM_MISMATCH", percent: "PERCENT_NOT_100", shares: "ZERO_SHARES" };
const filled = (f: ExpenseForm) => {
  const ids = f.people.filter((id) => (f.values[id] ?? "").trim() !== "");
  return ids.length ? ids : fail(EMPTY[f.splitType] ?? "NO_PARTICIPANTS");
};

function splitOf(f: ExpenseForm): SplitInput {
  const code = f.currencyCode;
  switch (f.splitType) {
    case "equal":
      return { type: "equal", userIds: f.included.length ? f.included : fail("NO_PARTICIPANTS") };
    case "exact":
      return { type: "exact", entries: filled(f).map((userId) => ({ userId, amountMinor: money(f.values[userId]!, code) })) };
    case "percent":
      return { type: "percent", entries: filled(f).map((userId) => ({ userId, basisPoints: parsePercent(f.values[userId]!) ?? fail("INVALID_NUMBER") })) };
    case "shares": {
      const entries = filled(f).map((userId) => {
        const s = f.values[userId]!.trim();
        return { userId, shares: /^\d{1,4}$/.test(s) && Number(s) <= 1000 ? Number(s) : fail("INVALID_NUMBER") };
      });
      return { type: "shares", entries };
    }
    case "adjustment":
      if (!f.included.length) fail("NO_PARTICIPANTS");
      return { type: "adjustment", entries: f.included.map((userId) => ({ userId, adjustmentMinor: signedMoney(f.values[userId] ?? "", code) })) };
  }
}

function wireSplit(s: SplitInput): WireSplit {
  switch (s.type) {
    case "exact":
      return { type: "exact", entries: s.entries.map((e) => ({ userId: e.userId, amountMinor: String(e.amountMinor) })) };
    case "adjustment":
      return { type: "adjustment", entries: s.entries.map((e) => ({ userId: e.userId, adjustmentMinor: String(e.adjustmentMinor) })) };
    default:
      return s;
  }
}

export type BuildResult = { ok: true; body: ExpenseBody; shares: Share[] } | { ok: false; code: FormErrorCode; error: string };

/** `me`: checks the server's non-group rule (2+ people with a share, me among them) before Save (hunt #23). */
export function buildExpenseInput(f: ExpenseForm, me?: string): BuildResult {
  try {
    if (!f.description.trim()) fail("DESCRIPTION");
    let amountMinor = 0n;
    try {
      amountMinor = parseMoney(f.amount.trim(), f.currencyCode);
    } catch {
      /* falls through to the > 0 check */
    }
    if (amountMinor <= 0n) fail("AMOUNT");
    if (!f.groupId && f.people.length < 2) fail("NO_ONE_ELSE");
    const kept = hasKeptPayers(f) ? f.kept : undefined;
    const payers = kept ? kept.payers.map((p) => ({ userId: p.userId, amountMinor: BigInt(p.amountMinor) })) : [{ userId: f.payer, amountMinor }];
    const split = splitOf(f);
    const shares = computeShares({ amountMinor, payers, split });
    if (!f.groupId && me && (shares.length < 2 || !shares.some((s) => s.userId === me))) fail("NO_ONE_ELSE");
    const details = f.details.trim();
    return {
      ok: true,
      shares,
      body: {
        groupId: f.groupId, description: f.description.trim(), ...(details ? { details } : {}), category: f.category,
        currencyCode: f.currencyCode, amountMinor: String(amountMinor), date: f.date,
        payers: payers.map((p) => ({ userId: p.userId, amountMinor: String(p.amountMinor) })),
        split: kept?.split ?? wireSplit(split),
        ...(f.baseUpdatedAt ? { baseUpdatedAt: f.baseUpdatedAt } : {}),
      },
    };
  } catch (e) {
    const code = e instanceof Invalid ? e.code : e instanceof SplitError ? e.code : null;
    if (code) return { ok: false, code, error: formErrorMessage(code) };
    throw e;
  }
}

/** Shares for the live preview, before a description or context is picked. Null until the numbers add up. */
export function previewShares(f: ExpenseForm): Share[] | null {
  const r = buildExpenseInput({ ...f, description: f.description || "-", groupId: f.groupId ?? "-" });
  return r.ok ? r.shares : null;
}

/** One-line summary under the amount: "$10.00 each · you get back $20.00". Null until the numbers add up. */
export function preview(f: ExpenseForm, me: string): string | null {
  const shares = previewShares(f);
  if (!shares) return null;
  const owed = shares.filter((s) => s.owedMinor > 0n).map((s) => s.owedMinor);
  const each = f.splitType === "equal" && owed.length > 1 && owed.every((v) => v === owed[0]) ? `${formatMoney(owed[0]!, f.currencyCode)} each` : null;
  const mine = shares.find((s) => s.userId === me);
  const net = mine ? mine.paidMinor - mine.owedMinor : 0n;
  const you = net > 0n ? `you get back ${formatMoney(net, f.currencyCode)}` : net < 0n ? `you owe ${formatMoney(-net, f.currencyCode)}` : null;
  return [each, you].filter(Boolean).join(" · ") || null;
}

/** Running "X left" / "X over" for exact and percent splits; null for other modes or unreadable input. */
export function leftover(f: ExpenseForm): { text: string; done: boolean } | null {
  try {
    if (f.splitType === "percent") {
      const left = 10000 - f.people.reduce((s, id) => s + (parsePercent(f.values[id] ?? "") ?? fail("INVALID_NUMBER")), 0);
      const pct = `${percentText(Math.abs(left))}%`;
      return { text: left < 0 ? `${pct} over` : `${pct} left`, done: left === 0 };
    }
    if (f.splitType !== "exact") return null;
    const total = parseMoney(f.amount.trim() || "0", f.currencyCode);
    const left = total - f.people.reduce((s, id) => s + money(f.values[id] ?? "", f.currencyCode), 0n);
    const text = formatMoney(left < 0n ? -left : left, f.currencyCode);
    return { text: left < 0n ? `${text} over` : `${text} left`, done: left === 0n };
  } catch {
    return null;
  }
}

/** New mode with fresh values; shares start at 1 each. Toggles (included) are kept. */
export function switchSplit(f: ExpenseForm, splitType: SplitType): ExpenseForm {
  const values = splitType === "shares" ? Object.fromEntries(f.people.map((id) => [id, "1"])) : {};
  return { ...f, splitType, values };
}

export const isDirty = (base: ExpenseForm | null, f: ExpenseForm) => !!base && JSON.stringify(base) !== JSON.stringify(f);

/** The money-relevant fields; people order doesn't matter (toggling someone off and on again appends them, hunt #18). */
export const moneyKey = (f: ExpenseForm) =>
  JSON.stringify([f.amount, f.currencyCode, f.payer, f.splitType, [...f.included].sort(), Object.entries(f.values).sort(), [...f.people].sort()]);

/** Adds people who joined (group refetch) while the form was open: shown, so they must count; not put in the split. */
export function withPeople(f: ExpenseForm, ids: string[]): ExpenseForm {
  const add = ids.filter((id) => !f.people.includes(id));
  return add.length ? { ...f, people: [...f.people, ...add] } : f;
}
/** Saving now would keep the several payers this expense was imported with. */
export const hasKeptPayers = (f: ExpenseForm) => !!f.kept && f.kept.money === moneyKey(f);

/** A create's id: the same for an identical re-send, new once the fields change (the server refuses a reuse). */
export function freshIdOnChange(newId: () => string): (body: unknown) => string {
  let id = newId();
  let sent: string | undefined;
  return (body) => {
    const next = JSON.stringify(body);
    if (sent !== undefined && sent !== next) id = newId();
    sent = next;
    return id;
  };
}

/** Form for editing `e`. A several-payer expense shows its biggest payer and keeps them all until money changes. */
export function formFromExpense(e: ExpenseLike, people: string[]): ExpenseForm {
  const code = e.currencyCode;
  const dec = (s: string) => toDecimalString(BigInt(s), code);
  const f: ExpenseForm = {
    ...newForm({ me: "", people, currencyCode: code, groupId: e.groupId, date: e.date }),
    description: e.description, amount: dec(e.amountMinor), category: e.category, details: e.details ?? "",
    ...(e.updatedAt ? { baseUpdatedAt: e.updatedAt } : {}),
  };
  const payers = e.splitInput?.payers ?? e.shares.map((s) => ({ userId: s.userId, amountMinor: s.paidMinor }));
  f.payer = [...payers].sort((a, b) => (BigInt(b.amountMinor) > BigInt(a.amountMinor) ? 1 : -1))[0]?.userId ?? "";
  const s = e.splitInput?.split;
  if (!s) return { ...f, included: e.shares.filter((x) => BigInt(x.owedMinor) > 0n).map((x) => x.userId) };
  f.splitType = s.type;
  if (s.type === "equal") f.included = s.userIds;
  else if (s.type === "exact") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, dec(x.amountMinor)]));
  else if (s.type === "percent") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, percentText(x.basisPoints)]));
  else if (s.type === "shares") f.values = Object.fromEntries(s.entries.map((x) => [x.userId, String(x.shares)]));
  else {
    f.included = s.entries.map((x) => x.userId);
    f.values = Object.fromEntries(s.entries.map((x) => [x.userId, dec(x.adjustmentMinor)]));
  }
  if (payers.length > 1) f.kept = { money: moneyKey(f), payers, split: s };
  return f;
}
