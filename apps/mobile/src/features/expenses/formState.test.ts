import { expect, test } from "bun:test";
import { newForm } from "./splitForm";
import { isDirty, sanitizeAmount, splitPreview, switchSplit } from "./formState";

const f = { ...newForm({ me: "a", people: ["a", "b", "c"], currencyCode: "USD", groupId: null, date: "2026-12-01" }), description: "x", amount: "30" };

test("sanitizeAmount keeps digits and one decimal separator, comma becomes dot", () => {
  expect(sanitizeAmount("12.5", "12.")).toBe("12.5");
  expect(sanitizeAmount("12,5", "12")).toBe("12.5");
  expect(sanitizeAmount("Lunch", "")).toBe("");
  expect(sanitizeAmount("1.2.3", "1.2")).toBe("1.2");
  expect(sanitizeAmount("10+2,5*2", "")).toBe("10+2.5*2");
  expect(sanitizeAmount("(1 x 2)/3-1", "")).toBe("(1 x 2)/3-1");
  expect(sanitizeAmount("1+1.2.3", "1+1.2")).toBe("1+1.2");
});

test("switchSplit resets values; shares default to 1 each", () => {
  expect(switchSplit({ ...f, values: { a: "5" } }, "exact").values).toEqual({});
  expect(switchSplit(f, "shares")).toMatchObject({ splitType: "shares", values: { a: "1", b: "1", c: "1" } });
});

test("splitPreview gives each person's owed amount, or empty when invalid", () => {
  expect(splitPreview(switchSplit(f, "shares")).get("b")).toBe(1000n);
  expect(splitPreview({ ...f, splitType: "percent", values: { a: "50", b: "50" } }).get("a")).toBe(1500n);
  expect(splitPreview({ ...f, splitType: "percent", values: { a: "10" } }).size).toBe(0);
});

test("isDirty compares against the baseline", () => {
  expect(isDirty(f, { ...f })).toBe(false);
  expect(isDirty(f, { ...f, description: "y" })).toBe(true);
  expect(isDirty(null, f)).toBe(false);
});
