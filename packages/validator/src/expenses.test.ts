import { describe, expect, test } from "bun:test";
import type { SplitInput } from "@repo/core";
import type { z } from "zod";
import {
  ExpenseInput,
  ExpenseListQuery,
  PaymentInput,
  Split,
} from "./expenses";

// Compile-time: validator Split output and core SplitInput must stay identical.
type Out = z.output<typeof Split>;
const toCore = (s: Out): SplitInput => s;
const fromCore = (s: SplitInput): Out => s;
void toCore;
void fromCore;

const A = "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b";
const B = "7f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b";

const expense = (over: Record<string, unknown> = {}) => ({
  groupId: null,
  description: " Dinner ",
  currencyCode: "USD",
  amountMinor: "1000",
  date: "2026-12-11",
  payers: [{ userId: A, amountMinor: "1000" }],
  split: { type: "equal", userIds: [A, B] },
  ...over,
});

describe("ExpenseInput", () => {
  test("parses, transforms money to bigint, defaults category", () => {
    const e = ExpenseInput.parse(expense());
    expect(e.amountMinor).toBe(1000n);
    expect(e.payers[0]!.amountMinor).toBe(1000n);
    expect(e.category).toBe("general");
    expect(e.description).toBe("Dinner");
  });
  test("rejects bad amountMinor values", () => {
    for (const amountMinor of ["012", "1.5", "-1", 1234, "100000000001", "0"])
      expect(ExpenseInput.safeParse(expense({ amountMinor })).success).toBe(
        false,
      );
  });
  test("rejects unknown category/currency, bad date, long description/details", () => {
    for (const over of [
      { category: "nope" },
      { currencyCode: "XYZ" },
      { date: "2026-02-30" },
      { description: "x".repeat(141) },
      { description: "  " },
      { details: "x".repeat(2001) },
      { groupId: "nope" },
      { payers: [] },
      { payers: [{ userId: A, amountMinor: "500" }, { userId: B, amountMinor: "500" }] }, // one payer per expense
    ])
      expect(ExpenseInput.safeParse(expense(over)).success).toBe(false);
  });
  test("groupId is required (nullable, not optional)", () => {
    const { groupId: _, ...rest } = expense();
    expect(ExpenseInput.safeParse(rest).success).toBe(false);
  });
});

describe("Split", () => {
  test("accepts each type", () => {
    expect(
      Split.parse({
        type: "exact",
        entries: [{ userId: A, amountMinor: "0" }],
      }),
    ).toEqual({
      type: "exact",
      entries: [{ userId: A, amountMinor: 0n }],
    });
    expect(
      Split.parse({
        type: "percent",
        entries: [{ userId: A, basisPoints: 10000 }],
      }).type,
    ).toBe("percent");
    expect(
      Split.parse({ type: "shares", entries: [{ userId: A, shares: 2 }] }).type,
    ).toBe("shares");
    const adj = Split.parse({
      type: "adjustment",
      entries: [{ userId: A, adjustmentMinor: "-50" }],
    });
    expect(adj).toEqual({
      type: "adjustment",
      entries: [{ userId: A, adjustmentMinor: -50n }],
    });
  });
  test("rejects out-of-range and malformed entries", () => {
    for (const s of [
      { type: "equal", userIds: [] },
      { type: "equal", userIds: Array(201).fill(A) },
      { type: "percent", entries: [{ userId: A, basisPoints: 10001 }] },
      { type: "percent", entries: [{ userId: A, basisPoints: 33.3 }] },
      { type: "shares", entries: [{ userId: A, shares: 1001 }] },
      { type: "shares", entries: [{ userId: A, shares: -1 }] },
      { type: "exact", entries: [{ userId: A, amountMinor: "-1" }] },
      { type: "exact", entries: [{ userId: A, amountMinor: 5 }] },
      { type: "payment", userIds: [A] },
    ])
      expect(Split.safeParse(s).success).toBe(false);
  });
});

test("ExpenseListQuery", () => {
  expect(ExpenseListQuery.parse({ groupId: A })).toEqual({
    limit: 20,
    groupId: A,
  });
  expect(ExpenseListQuery.safeParse({ friendId: "x" }).success).toBe(false);
});

describe("PaymentInput", () => {
  const p = {
    groupId: null,
    fromUserId: A,
    toUserId: B,
    amountMinor: "300",
    currencyCode: "USD",
    date: "2026-12-11",
  };
  test("parses", () => expect(PaymentInput.parse(p).amountMinor).toBe(300n));
  test("rejects self-payment and zero amount", () => {
    expect(PaymentInput.safeParse({ ...p, toUserId: A }).success).toBe(false);
    expect(PaymentInput.safeParse({ ...p, amountMinor: "0" }).success).toBe(
      false,
    );
  });
});

test("audit: details are trimmed and blank details are dropped", () => {
  const base = { groupId: null, description: "x", amountMinor: "100", currencyCode: "USD", date: "2026-01-01",
    payers: [{ userId: "6f1b1d9e-6a7e-4f3c-9a51-1e2f3a4b5c6d", amountMinor: "100" }],
    split: { type: "equal", userIds: ["6f1b1d9e-6a7e-4f3c-9a51-1e2f3a4b5c6d"] } };
  expect(ExpenseInput.parse({ ...base, details: "  hi  " }).details).toBe("hi");
  expect(ExpenseInput.parse({ ...base, details: "   " }).details).toBeUndefined();
});
