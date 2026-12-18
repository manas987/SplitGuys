import { describe, expect, test } from "bun:test";
import type { Expense } from "@repo/validator/responses";
import {
  buildExpense, fromExpense, initialForm, leftToAssign, parseSignedMoney, percentToBasisPoints, type SplitForm,
} from "./splitForm";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const C = "cccccccc-0000-4000-8000-000000000003";

const base = (over: Partial<SplitForm> = {}): SplitForm => ({
  ...initialForm({ meId: A, participantIds: [A, B, C], currencyCode: "USD", groupId: null, today: "2026-12-11" }),
  description: "Dinner",
  amount: "10.00",
  ...over,
});

describe("percentToBasisPoints (string parsing, no floats)", () => {
  test("parses whole and fractional percents", () => {
    expect(percentToBasisPoints("33.33")).toBe(3333);
    expect(percentToBasisPoints("50")).toBe(5000);
    expect(percentToBasisPoints("12.5")).toBe(1250);
    expect(percentToBasisPoints("")).toBe(0);
  });
  test("rejects junk and more than 2 decimals", () => {
    expect(() => percentToBasisPoints("33.333")).toThrow();
    expect(() => percentToBasisPoints("abc")).toThrow();
    expect(() => percentToBasisPoints("101")).toThrow();
  });
});

test("parseSignedMoney allows a leading minus", () => {
  expect(parseSignedMoney("-1.50", "USD")).toBe(-150n);
  expect(parseSignedMoney("2", "USD")).toBe(200n);
  expect(parseSignedMoney("", "USD")).toBe(0n);
});

test("initialForm: I pay, equal split among participants, default category and today", () => {
  const f = initialForm({ meId: A, participantIds: [A, B], currencyCode: "INR", groupId: "g1", today: "2026-12-11" });
  expect(f).toMatchObject({ mode: "equal", payerIds: [A], participantIds: [A, B], currencyCode: "INR", groupId: "g1", date: "2026-12-11", category: "general" });
});

describe("buildExpense", () => {
  test("equal split → wire body with money as strings + preview shares", () => {
    const r = buildExpense(base());
    if (!r.ok) throw new Error(r.error);
    expect(r.input).toEqual({
      groupId: null, description: "Dinner", category: "general", currencyCode: "USD", amountMinor: "1000",
      date: "2026-12-11", payers: [{ userId: A, amountMinor: "1000" }], split: { type: "equal", userIds: [A, B, C] },
    });
    expect(r.shares.map((s) => s.owedMinor)).toEqual([334n, 333n, 333n]);
  });

  test("details included only when non-empty", () => {
    const r = buildExpense(base({ details: "  notes " }));
    expect(r.ok && r.input.details).toBe("notes");
  });

  test("exact split must sum to the total", () => {
    const bad = buildExpense(base({ mode: "exact", values: { [A]: "5", [B]: "4" } }));
    expect(bad).toMatchObject({ ok: false, code: "EXACT_SUM_MISMATCH" });
    const ok = buildExpense(base({ mode: "exact", values: { [A]: "5", [B]: "4", [C]: "1" } }));
    expect(ok.ok && ok.input.split).toEqual({
      type: "exact",
      entries: [{ userId: A, amountMinor: "500" }, { userId: B, amountMinor: "400" }, { userId: C, amountMinor: "100" }],
    });
  });

  test("percent split → basis points", () => {
    const r = buildExpense(base({ mode: "percent", values: { [A]: "33.33", [B]: "33.33", [C]: "33.34" } }));
    expect(r.ok && r.input.split).toEqual({
      type: "percent",
      entries: [{ userId: A, basisPoints: 3333 }, { userId: B, basisPoints: 3333 }, { userId: C, basisPoints: 3334 }],
    });
    expect(buildExpense(base({ mode: "percent", values: { [A]: "50" } }))).toMatchObject({ ok: false, code: "PERCENT_NOT_100" });
  });

  test("shares default to 1 each; zero shares everywhere is invalid", () => {
    const r = buildExpense(base({ mode: "shares", values: { [A]: "2" } }));
    expect(r.ok && r.input.split).toEqual({
      type: "shares",
      entries: [{ userId: A, shares: 2 }, { userId: B, shares: 1 }, { userId: C, shares: 1 }],
    });
    expect(buildExpense(base({ mode: "shares", values: { [A]: "0", [B]: "0", [C]: "0" } })).ok).toBe(false);
  });

  test("adjustment split sends signed minor strings", () => {
    const r = buildExpense(base({ mode: "adjustment", values: { [A]: "1", [B]: "-1" } }));
    if (!r.ok) throw new Error(r.error);
    expect(r.input.split).toEqual({
      type: "adjustment",
      entries: [{ userId: A, adjustmentMinor: "100" }, { userId: B, adjustmentMinor: "-100" }, { userId: C, adjustmentMinor: "0" }],
    });
  });

  test("multiple payers must sum to the total", () => {
    const bad = buildExpense(base({ payerIds: [A, B], payerAmounts: { [A]: "6" } }));
    expect(bad).toMatchObject({ ok: false, code: "PAYERS_SUM_MISMATCH" });
    const ok = buildExpense(base({ payerIds: [A, B], payerAmounts: { [A]: "6", [B]: "4" } }));
    expect(ok.ok && ok.input.payers).toEqual([{ userId: A, amountMinor: "600" }, { userId: B, amountMinor: "400" }]);
  });

  test("form-level errors: description, amount, participants", () => {
    expect(buildExpense(base({ description: " " }))).toMatchObject({ ok: false, code: "DESCRIPTION" });
    expect(buildExpense(base({ amount: "" }))).toMatchObject({ ok: false, code: "AMOUNT" });
    expect(buildExpense(base({ amount: "1.234" }))).toMatchObject({ ok: false, code: "AMOUNT" });
    expect(buildExpense(base({ amount: "0" }))).toMatchObject({ ok: false, code: "AMOUNT" });
    expect(buildExpense(base({ participantIds: [] }))).toMatchObject({ ok: false, code: "NO_PARTICIPANTS" });
    expect(buildExpense(base({ participantIds: [A] }))).toMatchObject({ ok: false, code: "NO_ONE_ELSE" });
    expect(buildExpense(base({ participantIds: [A], groupId: "g1" })).ok).toBe(true);
    expect(buildExpense(base({ mode: "exact", values: { [A]: "x" } }))).toMatchObject({ ok: false, code: "INVALID_NUMBER" });
  });
});

describe("leftToAssign", () => {
  test("exact: total minus entered amounts (minor units)", () => {
    expect(leftToAssign(base({ mode: "exact", values: { [A]: "2.50" } }))).toEqual({ kind: "money", left: 750n });
  });
  test("percent: basis points remaining", () => {
    expect(leftToAssign(base({ mode: "percent", values: { [A]: "60", [B]: "50" } }))).toEqual({ kind: "percent", left: -1000 });
  });
  test("equal/shares: nothing to assign", () => {
    expect(leftToAssign(base())).toBeNull();
  });
});

test("fromExpense re-opens the editor from splitInput", () => {
  const e = {
    id: "e1", groupId: "g1", description: "Taxi", details: "late", category: "taxi", amountMinor: "1000",
    currencyCode: "USD", date: "2026-12-01", shares: [],
    splitInput: {
      payers: [{ userId: A, amountMinor: "600" }, { userId: B, amountMinor: "400" }],
      split: { type: "percent", entries: [{ userId: A, basisPoints: 3333 }, { userId: B, basisPoints: 6667 }] },
    },
  } as unknown as Expense;
  const f = fromExpense(e);
  expect(f).toMatchObject({
    description: "Taxi", details: "late", amount: "10.00", category: "taxi", groupId: "g1", date: "2026-12-01",
    mode: "percent", payerIds: [A, B], payerAmounts: { [A]: "6.00", [B]: "4.00" }, participantIds: [A, B],
    values: { [A]: "33.33", [B]: "66.67" },
  });
  const r = buildExpense(f);
  expect(r.ok && r.input.split).toEqual(e.splitInput!.split);
});
