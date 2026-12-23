import { expect, test } from "bun:test";
import { chartMonths, NON_GROUP, topWithRest, PERIOD_LABELS, periodRange, spendingFilter, summarizeSpending } from "./spending";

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

test("audit: converted is about the kept rows only; spendingFilter maps the UI choices", () => {
  const r = (id: string, currencyCode: string, groupId: string | null) =>
    ({ id, date: "2026-12-05", description: id, category: "general", groupId, groupName: groupId, currencyCode, minor: "100" });
  const rows = [r("a", "INR", "g1"), r("b", "USD", "g2")];
  expect(summarizeSpending(rows, spendingFilter("all", "g1", "", "2026-12-21"), "INR", {}).converted).toBe(false);
  expect(summarizeSpending(rows, spendingFilter("all", "", "", "2026-12-21"), "INR", { INR: 85, USD: 1 }).converted).toBe(true);
  expect(spendingFilter("month", NON_GROUP, "food", "2026-12-21")).toEqual({ from: "2026-12-01", to: "2026-12-31", groupIds: [null], categories: ["food"] });
  expect(PERIOD_LABELS.map(([p]) => p)).toEqual(["month", "lastMonth", "3months", "year", "all"]);
});

test("hunt #87: chart months end at this month, so one future-dated expense can't push real months out", () => {
  const byMonth = ["2026-10", "2026-11", "2026-12", "2027-01", "2099-01"].map((month) => ({ month, minor: 1n }));
  expect(chartMonths(byMonth, "2026-12-23", 2).map((m) => m.month)).toEqual(["2026-11", "2026-12"]);
  const future = [{ month: "2099-01", minor: 1n }]; // only future months: show them rather than nothing
  expect(chartMonths(future, "2026-12-23", 12)).toEqual(future);
});

test("hunt #87: categories past the shown ones fold into one rest amount", () => {
  const cats = [5n, 4n, 3n, 2n, 1n].map((minor, i) => ({ category: `c${i}`, minor }));
  expect(topWithRest(cats, 3)).toEqual({ shown: cats.slice(0, 2), rest: 6n }); // 3 rows: 2 + everything else
  expect(topWithRest(cats, 5)).toEqual({ shown: cats, rest: 0n }); // fits: no fold
});
