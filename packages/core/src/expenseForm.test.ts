import { describe, expect, test } from "bun:test";
import {
  buildExpenseInput, type ExpenseForm, type ExpenseLike, formFromExpense, isDirty, leftover, newForm, parsePercent, preview,
  previewShares, switchSplit, withPeople, hasKeptPayers, moneyKey,
} from "./expenseForm";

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
    expect(buildExpenseInput(solo)).toEqual({ ok: false, code: "NO_ONE_ELSE", error: "Pick a group, or split it with a friend and include yourself" });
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

  test("one payer covers the total", () => {
    expect(body(base({ payer: B })).payers).toEqual([{ userId: B, amountMinor: "3000" }]);
  });

  test("adjustment with nobody included → pick someone", () => {
    expect(error(base({ splitType: "adjustment", included: [] }))).toBe("Pick at least one person");
  });
});

describe("leftover", () => {
  test("exact shows money left or over; percent shows % left; other modes null", () => {
    expect(leftover(base({ splitType: "exact", values: { [A]: "10" } }))).toEqual({ text: "$20.00 left", done: false });
    expect(leftover(base({ splitType: "exact", values: { [A]: "40" } }))).toEqual({ text: "$10.00 over", done: false });
    expect(leftover(base({ splitType: "exact", values: { [A]: "30" } }))).toEqual({ text: "$0.00 left", done: true });
    expect(leftover(base({ splitType: "percent", values: { [A]: "12.5" } }))).toEqual({ text: "87.5% left", done: false });
    expect(leftover(base({ splitType: "percent", values: { [A]: "66.67" } }))).toEqual({ text: "33.33% left", done: false });
    expect(leftover(base({ splitType: "percent", values: { [A]: "x" } }))).toBeNull();
    expect(leftover(base())).toBeNull();
  });
});

test("parsePercent", () => {
  expect(parsePercent("100")).toBe(10000);
  expect(parsePercent("0.5")).toBe(50);
  expect(parsePercent("33.333")).toBeNull();
  expect(parsePercent("101")).toBeNull();
  expect(parsePercent("")).toBe(0);
  expect(parsePercent("33.")).toBe(3300); // mid-typing
});

describe("formFromExpense (edit)", () => {
  const e = (splitInput: ExpenseLike["splitInput"]) =>
    ({ groupId: "g1", description: "Taxi", details: "n", category: "taxi", amountMinor: "3000", currencyCode: "USD",
      date: "2026-11-02", splitInput, shares: [] }) as ExpenseLike;

  test("round-trips every split type through buildExpenseInput", () => {
    const splits = [
      { type: "equal", userIds: [A, B] },
      { type: "exact", entries: [{ userId: A, amountMinor: "1000" }, { userId: B, amountMinor: "2000" }] },
      { type: "percent", entries: [{ userId: A, basisPoints: 2550 }, { userId: B, basisPoints: 7450 }] },
      { type: "shares", entries: [{ userId: A, shares: 1 }, { userId: B, shares: 2 }] },
      { type: "adjustment", entries: [{ userId: A, adjustmentMinor: "-500" }, { userId: B, adjustmentMinor: "500" }] },
    ];
    for (const split of splits) {
      const payers = [{ userId: B, amountMinor: "3000" }];
      const f = formFromExpense(e({ payers, split } as never), [A, B]);
      expect(body(f)).toEqual({ groupId: "g1", description: "Taxi", details: "n", category: "taxi", currencyCode: "USD",
        amountMinor: "3000", date: "2026-11-02", payers, split } as never);
    }
  });

  test("legacy multi-payer opens with the biggest payer", () => {
    const payers = [{ userId: A, amountMinor: "1000" }, { userId: B, amountMinor: "2000" }];
    expect(formFromExpense(e({ payers, split: { type: "equal", userIds: [A, B] } }), [A, B]).payer).toBe(B);
  });

  test("no splitInput (imported): equal among people who owe, payer from shares", () => {
    const f = formFromExpense({ ...e(null), shares: [
      { userId: A, paidMinor: "3000", owedMinor: "1500" }, { userId: B, paidMinor: "0", owedMinor: "1500" }, { userId: C, paidMinor: "0", owedMinor: "0" },
    ] }, [A, B, C]);
    expect(f).toMatchObject({ payer: A, splitType: "equal", included: [A, B] });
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

test("previewShares: owed per person before a description or context exists", () => {
  const s = previewShares(base({ description: "", groupId: null }))!;
  expect(s.map((x) => [x.userId, x.owedMinor])).toEqual([[A, 1000n], [B, 1000n], [C, 1000n]]);
  expect(previewShares(base({ amount: "" }))).toBeNull();
});

test("switchSplit: shares start at 1 each, other modes start blank, toggles kept", () => {
  const f = base({ included: [A, B], values: { [A]: "9" } });
  expect(switchSplit(f, "shares")).toMatchObject({ splitType: "shares", values: { [A]: "1", [B]: "1", [C]: "1" }, included: [A, B] });
  expect(switchSplit(f, "exact").values).toEqual({});
});

test("isDirty", () => {
  expect(isDirty(base(), base())).toBe(false);
  expect(isDirty(base(), base({ amount: "31" }))).toBe(true);
  expect(isDirty(null, base())).toBe(false);
});

test("audit: a signed adjustment must be a plain number (\"-5+2\" is not -7)", () => {
  expect(error(base({ splitType: "adjustment", values: { [A]: "-5+2" } }))).toBe("Check the amounts");
  expect(error(base({ splitType: "adjustment", values: { [A]: "5+2" } }))).toBeNull();
});

test("hunt #15: people who joined while the form was open are added, not ignored; nothing else changes", () => {
  const f = newForm({ me: "a", people: ["a", "b"], currencyCode: "USD", groupId: "g", date: "2026-12-01" });
  const g = withPeople(f, ["a", "b", "d"]);
  expect(g.people).toEqual(["a", "b", "d"]);
  expect(g.included).toEqual(f.included); // not silently added to the split
  expect(withPeople(f, ["a", "b"])).toBe(f); // no change → same object (no re-render loop)
});

test("hunt #18: untick and re-tick someone keeps an imported expense's several payers", () => {
  const f = { ...newForm({ me: "a", people: ["a", "b", "c"], currencyCode: "USD", groupId: "g", date: "2026-12-01" }), amount: "30" };
  const kept = { ...f, kept: { money: moneyKey(f), payers: [], split: { type: "equal", userIds: [] } } } as ExpenseForm;
  const again = { ...kept, included: ["b", "c", "a"] }; // same people, toggled back in another order
  expect(hasKeptPayers(again)).toBe(true);
});

test("hunt #23: a non-group split the server refuses is blocked in the form (me left out, or only me)", () => {
  const f = { ...newForm({ me: A, people: [A, B, C], currencyCode: "USD", groupId: null, date: "2026-12-01" }), description: "Lunch", amount: "9" };
  expect(buildExpenseInput(f, A).ok).toBe(true);
  const notMe = { ...f, payer: B, people: [A, B, C], splitType: "exact" as const, values: { [A]: "0", [B]: "0", [C]: "9" } };
  expect(buildExpenseInput(notMe, A)).toMatchObject({ ok: false, code: "NO_ONE_ELSE" });
  const onlyMe = { ...f, splitType: "exact" as const, values: { [A]: "9", [B]: "0", [C]: "0" } };
  expect(buildExpenseInput(onlyMe, A)).toMatchObject({ ok: false, code: "NO_ONE_ELSE" });
  expect(buildExpenseInput({ ...onlyMe, groupId: "g1" }, A).ok).toBe(true); // groups have no such rule
});

test("hunt #8: percent accepts '.5', adjustment accepts '+5'", () => {
  expect(parsePercent(".5")).toBe(50);
  expect(parsePercent(".")).toBe(null);
  const f = { ...newForm({ me: A, people: [A, B], currencyCode: "USD", groupId: "g1", date: "2026-12-01" }), description: "x", amount: "10",
    splitType: "adjustment" as const, values: { [A]: "+5", [B]: "" } };
  expect(buildExpenseInput(f).ok).toBe(true);
});
