import { describe, expect, test } from "bun:test";
import { avatarTint, dateBlock, safeNext, sortBalances } from "./format";

// Shared wording, dates and initials are tested in packages/core (display, dates, activity).

test("sortBalances orders by largest magnitude first, never comparing across floats", () => {
  const rows = [{ amountMinor: "-50" }, { amountMinor: "300" }, { amountMinor: "-1000" }];
  expect(sortBalances(rows, (r) => r.amountMinor).map((r) => r.amountMinor)).toEqual(["-1000", "300", "-50"]);
});

test("deterministic avatar tint", () => {
  expect(avatarTint("u1")).toBe(avatarTint("u1"));
  expect(avatarTint("u1")).toMatch(/^#/);
});

test("dateBlock: month abbreviation + day, no timezone shift", () => {
  expect(dateBlock("2026-12-01")).toEqual({ month: "DEC", day: "1" });
});

describe("safeNext (no open redirect)", () => {
  test("accepts same-site paths only", () => {
    expect(safeNext("/groups/1")).toBe("/groups/1");
    expect(safeNext("//evil.com")).toBe("/dashboard");
    expect(safeNext("https://evil.com")).toBe("/dashboard");
    expect(safeNext("/\\evil.com")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
});
