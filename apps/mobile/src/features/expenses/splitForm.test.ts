import { describe, expect, test } from "bun:test";
import type { Expense } from "@repo/api-client";
import { buildExpenseInput, formFromExpense, leftover, newForm, parsePercent, preview, type ExpenseForm } from "./splitForm";

const A = "a";
const B = "b";
const C = "c";
const base = (over: Partial<ExpenseForm> = {}): ExpenseForm => ({
  ...newForm({ me: A, people: [A, B, C], currencyCode: "USD", groupId: "g1", date: "2026-12-01" }),
  description: "Dinner",
  amount: "30",
  ...over,
});
const body = (f: ExpenseForm) => {
  const r = buildExpenseInput(f);
  if (!r.ok) throw new Error(r.error);
  return r.body;
};
const error = (f: ExpenseForm) => {
  const r = buildExpenseInput(f);
  return r.ok ? null : r.error;
};

describe("newForm", () => {
  test("defaults: I paid, split equally between everyone, general category", () => {
    const f = newForm({ me: A, people: [A, B], currencyCode: "INR", groupId: null, date: "2026-12-01" });
    expect(f).toMatchObject({ payer: A, splitType: "equal", included: [A, B], category: "general", groupId: null, currencyCode: "INR" });
  });
});

describe("buildExpenseInput", () => {
  test("equal split, single payer → wire body with money strings", () => {
    expect(body(base({ details: " note " }))).toEqual({
      groupId: "g1", description: "Dinner", details: "note", category: "general", currencyCode: "USD",
      amountMinor: "3000", date: "2026-12-01", payers: [{ userId: A, amountMinor: "3000" }],
      split: { type: "equal", userIds: [A, B, C] },
    });
  });

  test("no group and nobody else → blocked; a group with only me is fine", () => {
    const solo = { ...newForm({ me: A, people: [A], currencyCode: "USD", groupId: null, date: "2026-12-01" }), description: "Lunch", amount: "5" };
    expect(buildExpenseInput(solo)).toEqual({ ok: false, error: "Pick a group or a friend to split with" });
    expect(buildExpenseInput({ ...solo, groupId: "g1" }).ok).toBe(true);
  });

  test("empty details are omitted", () => {
    expect(body(base())).not.toHaveProperty("details");
  });

  test("validation: description, amount, nobody included", () => {
    expect(error(base({ description: "  " }))).toBe("Add a description");
    expect(error(base({ amount: "" }))).toBe("Enter a valid amount");
    expect(error(base({ amount: "1.234" }))).toBe("Enter a valid amount");
    expect(error(base({ amount: "0" }))).toBe("Enter a valid amount");
    expect(error(base({ included: [] }))).toBe("Pick at least one person");
  });

  test("respects currency decimals (JPY)", () => {
    expect(body(base({ currencyCode: "JPY", amount: "500" })).amountMinor).toBe("500");
    expect(error(base({ currencyCode: "JPY", amount: "5.5" }))).toBe("Enter a valid amount");
  });

  test("exact split must sum to total", () => {
    const f = base({ splitType: "exact", values: { [A]: "10", [B]: "20" } });
    expect(body(f).split).toEqual({ type: "exact", entries: [{ userId: A, amountMinor: "1000" }, { userId: B, amountMinor: "2000" }] });
    expect(error({ ...f, values: { [A]: "10", [B]: "5" } })).toBe("Amounts must add up to the total");
    expect(error({ ...f, values: { [A]: "abc" } })).toBe("Check the amounts");
  });

  test("percent split → basis points, must be 100%", () => {
    const f = base({ splitType: "percent", values: { [A]: "33.33", [B]: "33.33", [C]: "33.34" } });
    expect(body(f).split).toEqual({
      type: "percent",
      entries: [{ userId: A, basisPoints: 3333 }, { userId: B, basisPoints: 3333 }, { userId: C, basisPoints: 3334 }],
    });
    expect(error({ ...f, values: { [A]: "50" } })).toBe("Percentages must add up to 100%");
  });

  test("empty exact/percent entries explain the real problem", () => {
    expect(error(base({ splitType: "percent", values: {} }))).toBe("Percentages must add up to 100%");
    expect(error(base({ splitType: "exact", values: {} }))).toBe("Amounts must add up to the total");
  });

  test("shares split", () => {
    const f = base({ splitType: "shares", values: { [A]: "2", [B]: "1", [C]: "" } });
    expect(body(f).split).toEqual({ type: "shares", entries: [{ userId: A, shares: 2 }, { userId: B, shares: 1 }] });
    expect(error({ ...f, values: { [A]: "1.5" } })).toBe("Check the amounts");
    expect(error({ ...f, values: {} })).toBe("Give someone at least one share");
  });

  test("adjustment split covers included people, signed values", () => {
    const f = base({ splitType: "adjustment", values: { [A]: "10", [B]: "-5" } });
    expect(body(f).split).toEqual({
      type: "adjustment",
      entries: [{ userId: A, adjustmentMinor: "1000" }, { userId: B, adjustmentMinor: "-500" }, { userId: C, adjustmentMinor: "0" }],
    });
    expect(error({ ...f, values: { [A]: "40" } })).toBe("Adjustments are larger than the total");
  });

  test("multiple payers must sum to total; zero payers dropped", () => {
    const f = base({ payer: "multi", payerAmounts: { [A]: "20", [B]: "10", [C]: "0" } });
    expect(body(f).payers).toEqual([{ userId: A, amountMinor: "2000" }, { userId: B, amountMinor: "1000" }]);
    expect(error({ ...f, payerAmounts: { [A]: "20" } })).toBe("Paid amounts must add up to the total");
  });
});

describe("leftover", () => {
  test("exact / multi-payer show money left or over; percent shows % left", () => {
    expect(leftover(base({ splitType: "exact", values: { [A]: "10" } }), "split")).toEqual({ text: "$20.00 left", done: false });
    expect(leftover(base({ splitType: "exact", values: { [A]: "40" } }), "split")).toEqual({ text: "$10.00 over", done: false });
    expect(leftover(base({ splitType: "exact", values: { [A]: "30" } }), "split")).toEqual({ text: "$0.00 left", done: true });
    expect(leftover(base({ splitType: "percent", values: { [A]: "12.5" } }), "split")).toEqual({ text: "87.5% left", done: false });
    expect(leftover(base({ payer: "multi", payerAmounts: { [A]: "5" } }), "payers")).toEqual({ text: "$25.00 left", done: false });
    expect(leftover(base(), "split")).toBeNull();
  });
});

test("parsePercent", () => {
  expect(parsePercent("100")).toBe(10000);
  expect(parsePercent("0.5")).toBe(50);
  expect(parsePercent("33.333")).toBeNull();
  expect(parsePercent("101")).toBeNull();
  expect(parsePercent("")).toBe(0);
});

describe("formFromExpense (edit)", () => {
  const e = (splitInput: Expense["splitInput"]) =>
    ({ id: "e1", groupId: "g1", description: "Taxi", details: "n", category: "taxi", amountMinor: "3000", currencyCode: "USD",
      date: "2026-11-02", splitInput, shares: [{ userId: A }, { userId: B }] }) as unknown as Expense;

  test("round-trips every split type through buildExpenseInput", () => {
    const splits = [
      { type: "equal", userIds: [A, B] },
      { type: "exact", entries: [{ userId: A, amountMinor: "1000" }, { userId: B, amountMinor: "2000" }] },
      { type: "percent", entries: [{ userId: A, basisPoints: 2550 }, { userId: B, basisPoints: 7450 }] },
      { type: "shares", entries: [{ userId: A, shares: 1 }, { userId: B, shares: 2 }] },
      { type: "adjustment", entries: [{ userId: A, adjustmentMinor: "-500" }, { userId: B, adjustmentMinor: "500" }] },
    ];
    for (const split of splits) {
      const payers = [{ userId: A, amountMinor: "1000" }, { userId: B, amountMinor: "2000" }];
      const f = formFromExpense(e({ payers, split } as never), [A, B]);
      expect(body(f)).toEqual({ groupId: "g1", description: "Taxi", details: "n", category: "taxi", currencyCode: "USD",
        amountMinor: "3000", date: "2026-11-02", payers, split } as never);
    }
  });

  test("single payer maps to payer id", () => {
    const f = formFromExpense(e({ payers: [{ userId: B, amountMinor: "3000" }], split: { type: "equal", userIds: [A] } } as never), [A, B]);
    expect(f.payer).toBe(B);
  });
});

describe("preview", () => {
  test("equal: per-person amount and what I get back; works before a description is typed", () => {
    expect(preview(base({ description: "" }), A)).toBe("$10.00 each · you get back $20.00");
  });
  test("someone else paid → what I owe; uneven split → no 'each'", () => {
    expect(preview(base({ payer: B }), A)).toBe("$10.00 each · you owe $10.00");
    expect(preview(base({ splitType: "exact", values: { [A]: "5", [B]: "25", [C]: "" } }), A)).toBe("you get back $25.00");
  });
  test("nothing to show until it adds up", () => {
    expect(preview(base({ amount: "" }), A)).toBeNull();
    expect(preview(base({ payer: B, splitType: "exact", values: { [A]: "0", [B]: "30" } }), A)).toBeNull();
  });
});
