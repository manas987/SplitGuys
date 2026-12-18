import { expect, test } from "bun:test";
import { sanitizeAmountInput, settleAmount } from "./settle";

test("settleAmount allows partial payments and says what's still owed", () => {
  expect(settleAmount("4.5", 1000n, "USD")).toEqual({ ok: true, minor: 450n, rest: 550n });
  expect(settleAmount(" 10 ", 1000n, "USD")).toEqual({ ok: true, minor: 1000n, rest: 0n });
  expect(settleAmount("5+5", 1000n, "USD")).toEqual({ ok: true, minor: 1000n, rest: 0n });
});

test("settleAmount refuses empty, zero, junk and paying more than owed (no advances)", () => {
  expect(settleAmount("", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("0", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("x", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("10.01", 1000n, "USD")).toEqual({ ok: false, error: "That's more than the $10.00 owed" });
});

test("sanitizeAmountInput keeps digits, one dot per number and maths; comma becomes dot", () => {
  expect(sanitizeAmountInput("12.5", "12.")).toBe("12.5");
  expect(sanitizeAmountInput("12,5", "12")).toBe("12.5");
  expect(sanitizeAmountInput("Lunch", "")).toBe("");
  expect(sanitizeAmountInput("1.2.3", "1.2")).toBe("1.2");
  expect(sanitizeAmountInput("10+2,5*2", "")).toBe("10+2.5*2");
  expect(sanitizeAmountInput("(1 x 2)/3-1", "")).toBe("(1 x 2)/3-1");
  expect(sanitizeAmountInput("1+1.2.3", "1+1.2")).toBe("1+1.2");
  expect(sanitizeAmountInput(".5", "")).toBe(".5");
});
