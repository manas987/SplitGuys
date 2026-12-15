import { expect, test } from "bun:test";
import { periodRange, summarizeSpending } from "./spending";

const row = (id: string, date: string, category: string, groupId: string | null, currencyCode: string, minor: string) =>
  ({ id, date, description: id, category, groupId, groupName: groupId && `G-${groupId}`, currencyCode, minor });
const rows = [
  row("a", "2026-10-05", "food", "g1", "INR", "10000"),
  row("b", "2026-12-01", "food", null, "INR", "5000"),
  row("c", "2026-12-03", "travel", "g1", "USD", "1000"), // $10 → ₹850 at 85
  row("d", "2026-12-09", "rent", "g2", "INR", "30000"),
];
const rates = { USD: 1, INR: 85 };

test("everything, converted to one currency, sorted biggest first", () => {
  const s = summarizeSpending(rows, {}, "INR", rates);
  expect(s.total).toBe(10000n + 5000n + 85000n + 30000n);
  expect(s.count).toBe(4);
  expect(s.byCategory.map((c) => [c.category, c.minor])).toEqual([["travel", 85000n], ["rent", 30000n], ["food", 15000n]]);
  expect(s.byGroup.map((g) => [g.groupId, g.name, g.minor])).toEqual([["g1", "G-g1", 95000n], ["g2", "G-g2", 30000n], [null, null, 5000n]]);
  expect(s.byMonth).toEqual([{ month: "2026-10", minor: 10000n }, { month: "2026-11", minor: 0n }, { month: "2026-12", minor: 120000n }]);
  expect(s.top.map((t) => t.id)).toEqual(["c", "d", "a", "b"]);
  expect(s.missing).toEqual([]);
});

test("filters: date range, groups (null = non-group), categories", () => {
  expect(summarizeSpending(rows, { from: "2026-12-01", to: "2026-12-31" }, "INR", rates).count).toBe(3);
  expect(summarizeSpending(rows, { groupIds: [null] }, "INR", rates).total).toBe(5000n);
  expect(summarizeSpending(rows, { categories: ["food", "rent"] }, "INR", rates).total).toBe(45000n);
});

test("no rate → that currency is left out and reported", () => {
  const s = summarizeSpending(rows, {}, "INR", {});
  expect(s.total).toBe(45000n);
  expect(s.missing).toEqual(["USD"]);
});

test("periodRange presets", () => {
  const today = "2026-12-15";
  expect(periodRange("month", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  expect(periodRange("lastMonth", today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  expect(periodRange("3months", today)).toEqual({ from: "2026-10-01", to: "2026-12-31" });
  expect(periodRange("year", today)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  expect(periodRange("all", today)).toEqual({});
  expect(periodRange("lastMonth", "2026-01-10")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
});
