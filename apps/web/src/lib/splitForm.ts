// Pure state for the add/edit expense form: raw user strings in, wire body (money as strings) out.
// No floats anywhere: money goes through parseMoney, percents through string → basis points.
import { computeShares, parseMoney, SplitError, toDecimalString, type Share, type SplitInput } from "@repo/core";
import type { ExpenseInputBody } from "@repo/api-client";
import type { Expense } from "@repo/validator/responses";

export type SplitMode = SplitInput["type"];
export const SPLIT_MODES: SplitMode[] = ["equal", "exact", "percent", "shares", "adjustment"];

export type SplitForm = {
  description: string;
  amount: string;
  currencyCode: string;
  category: string;
  date: string;
  details: string;
  groupId: string | null;
  participantIds: string[];
  /** One id = single payer paying everything; more = multi-payer using payerAmounts. */
  payerIds: string[];
  payerAmounts: Record<string, string>;
  mode: SplitMode;
  /** Per-user raw input for the current mode (exact amount, percent, shares, adjustment). */
  values: Record<string, string>;
};

export type FormErrorCode = SplitError["code"] | "DESCRIPTION" | "AMOUNT" | "INVALID_NUMBER" | "NO_ONE_ELSE";
export type BuildResult =
  | { ok: true; input: ExpenseInputBody; shares: Share[] }
  | { ok: false; code: FormErrorCode; error: string };

const MESSAGES: Record<FormErrorCode, string> = {
  DESCRIPTION: "Add a description.",
  AMOUNT: "Enter a valid amount.",
  INVALID_NUMBER: "One of the split values isn't a valid number.",
  NO_PAYERS: "Someone has to pay.",
  NO_PARTICIPANTS: "Pick at least one person to split with.",
  NO_ONE_ELSE: "Pick a group or a friend to split with.",
  DUPLICATE_USER: "A person is listed twice.",
  NEGATIVE_AMOUNT: "Someone would owe a negative amount.",
  PAYERS_SUM_MISMATCH: "Payer amounts must add up to the total.",
  EXACT_SUM_MISMATCH: "Amounts must add up to the total.",
  PERCENT_NOT_100: "Percentages must add up to 100%.",
  ZERO_SHARES: "Give at least one person a share.",
  ADJUSTMENT_EXCEEDS_TOTAL: "Adjustments exceed the total.",
  AMOUNT_OUT_OF_RANGE: "Enter a valid amount.",
};
export const errorMessage = (code: string) => MESSAGES[code as FormErrorCode] ?? "Something is off with this split.";

export function initialForm(o: {
  meId: string; participantIds: string[]; currencyCode: string; groupId: string | null; today: string;
}): SplitForm {
  return {
    description: "", amount: "", currencyCode: o.currencyCode, category: "general", date: o.today, details: "",
    groupId: o.groupId, participantIds: o.participantIds, payerIds: [o.meId], payerAmounts: {}, mode: "equal", values: {},
  };
}

/** "33.33" → 3333. Empty → 0. Throws on junk, >2 decimals or >100. */
export function percentToBasisPoints(s: string): number {
  const t = s.trim();
  if (t === "") return 0;
  const m = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(t);
  if (!m) throw new Error(`Invalid percent: ${s}`);
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (bp > 10000) throw new Error(`Percent over 100: ${s}`);
  return bp;
}
const bpToPercent = (bp: number) => `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")}`;

/** Decimal money string that may be negative (adjustments). Empty → 0n. */
export function parseSignedMoney(s: string, code: string): bigint {
  const t = s.trim();
  if (t === "" || t === "-") return 0n;
  return t.startsWith("-") ? -parseMoney(t.slice(1), code) : parseMoney(t, code);
}
const money = (s: string, code: string) => (s.trim() === "" ? 0n : parseMoney(s.trim(), code));
const shareCount = (s: string | undefined) => {
  const t = (s ?? "1").trim() || "0";
  if (!/^\d{1,4}$/.test(t) || Number(t) > 1000) throw new Error(`Invalid shares: ${s}`);
  return Number(t);
};

class InvalidNumber extends Error {}
const guard = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch {
    throw new InvalidNumber();
  }
};

function splitOf(f: SplitForm): SplitInput {
  const ids = f.participantIds;
  const v = (id: string) => f.values[id] ?? "";
  return guard((): SplitInput => {
    switch (f.mode) {
      case "equal": return { type: "equal", userIds: ids };
      case "exact": return { type: "exact", entries: ids.map((userId) => ({ userId, amountMinor: money(v(userId), f.currencyCode) })) };
      case "percent": return { type: "percent", entries: ids.map((userId) => ({ userId, basisPoints: percentToBasisPoints(v(userId)) })) };
      case "shares": return { type: "shares", entries: ids.map((userId) => ({ userId, shares: shareCount(f.values[userId]) })) };
      case "adjustment": return { type: "adjustment", entries: ids.map((userId) => ({ userId, adjustmentMinor: parseSignedMoney(v(userId), f.currencyCode) })) };
    }
  });
}

function wireSplit(s: SplitInput): ExpenseInputBody["split"] {
  switch (s.type) {
    case "exact": return { type: "exact", entries: s.entries.map((e) => ({ userId: e.userId, amountMinor: String(e.amountMinor) })) };
    case "adjustment": return { type: "adjustment", entries: s.entries.map((e) => ({ userId: e.userId, adjustmentMinor: String(e.adjustmentMinor) })) };
    default: return s;
  }
}

function payersOf(f: SplitForm, total: bigint) {
  if (f.payerIds.length === 1) return [{ userId: f.payerIds[0]!, amountMinor: total }];
  return guard(() => f.payerIds.map((userId) => ({ userId, amountMinor: money(f.payerAmounts[userId] ?? "", f.currencyCode) })));
}

const fail = (code: FormErrorCode): BuildResult => ({ ok: false, code, error: errorMessage(code) });

export function buildExpense(f: SplitForm): BuildResult {
  const description = f.description.trim();
  if (!description) return fail("DESCRIPTION");
  let total: bigint;
  try {
    total = parseMoney(f.amount.trim(), f.currencyCode);
  } catch {
    return fail("AMOUNT");
  }
  if (total <= 0n) return fail("AMOUNT");
  if (f.participantIds.length === 0) return fail("NO_PARTICIPANTS");
  if (!f.groupId && f.participantIds.length < 2) return fail("NO_ONE_ELSE");
  try {
    const split = splitOf(f);
    const payers = payersOf(f, total);
    const shares = computeShares({ amountMinor: total, payers, split });
    const details = f.details.trim();
    const input: ExpenseInputBody = {
      groupId: f.groupId, description, category: f.category, currencyCode: f.currencyCode,
      amountMinor: String(total), date: f.date,
      payers: payers.filter((p) => p.amountMinor > 0n).map((p) => ({ userId: p.userId, amountMinor: String(p.amountMinor) })),
      split: wireSplit(split),
      ...(details ? { details } : {}),
    };
    return { ok: true, input, shares };
  } catch (e) {
    if (e instanceof SplitError) return fail(e.code);
    if (e instanceof InvalidNumber) return fail("INVALID_NUMBER");
    throw e;
  }
}

export type Left = { kind: "money"; left: bigint } | { kind: "percent"; left: number } | null;

/** What is still unassigned in exact/percent modes (negative = over). Null when not applicable or unparsable. */
export function leftToAssign(f: SplitForm): Left {
  try {
    if (f.mode === "exact") {
      const total = money(f.amount, f.currencyCode);
      return { kind: "money", left: f.participantIds.reduce((l, id) => l - money(f.values[id] ?? "", f.currencyCode), total) };
    }
    if (f.mode === "percent")
      return { kind: "percent", left: f.participantIds.reduce((l, id) => l - percentToBasisPoints(f.values[id] ?? ""), 10000) };
  } catch {
    /* unparsable input: the save-time error explains it */
  }
  return null;
}

/** Remaining amount the payers still have to cover (multi-payer footer). */
export function payersLeft(f: SplitForm): bigint | null {
  try {
    const total = money(f.amount, f.currencyCode);
    return f.payerIds.reduce((l, id) => l - money(f.payerAmounts[id] ?? "", f.currencyCode), total);
  } catch {
    return null;
  }
}

export function fromExpense(e: Expense): SplitForm {
  const code = e.currencyCode;
  const dec = (m: string) => toDecimalString(BigInt(m), code);
  const si = e.splitInput;
  const payers = si?.payers ?? e.shares.filter((s) => s.paidMinor !== "0").map((s) => ({ userId: s.userId, amountMinor: s.paidMinor }));
  const split = si?.split;
  const values: Record<string, string> = {};
  let participantIds = e.shares.filter((s) => s.owedMinor !== "0").map((s) => s.userId);
  let mode: SplitMode = "equal";
  if (split) {
    mode = split.type;
    if (split.type === "equal") participantIds = split.userIds;
    else {
      participantIds = split.entries.map((x) => x.userId);
      for (const x of split.entries) {
        if ("amountMinor" in x) values[x.userId] = dec(x.amountMinor);
        else if ("basisPoints" in x) values[x.userId] = bpToPercent(x.basisPoints);
        else if ("shares" in x) values[x.userId] = String(x.shares);
        else values[x.userId] = dec(x.adjustmentMinor);
      }
    }
  }
  return {
    description: e.description, amount: dec(e.amountMinor), currencyCode: code, category: e.category, date: e.date,
    details: e.details ?? "", groupId: e.groupId, participantIds, mode, values,
    payerIds: payers.map((p) => p.userId),
    payerAmounts: payers.length > 1 ? Object.fromEntries(payers.map((p) => [p.userId, dec(p.amountMinor)])) : {},
  };
}
