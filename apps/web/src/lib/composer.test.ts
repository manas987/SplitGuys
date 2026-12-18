import { expect, test } from "bun:test";
import { dateChipLabel, usesToggles } from "./composer";

test("usesToggles: equal/adjustment pick people with toggles; the rest list everyone", () => {
  expect(["equal", "exact", "percent", "shares", "adjustment"].map((m) => usesToggles(m as never))).toEqual([true, false, false, false, true]);
});

test("dateChipLabel: Today / Yesterday / '11 Dec', no locale-ambiguous numbers", () => {
  expect(dateChipLabel("2026-12-11", "2026-12-11")).toBe("Today");
  expect(dateChipLabel("2026-12-10", "2026-12-11")).toBe("Yesterday");
  expect(dateChipLabel("2026-11-30", "2026-12-11")).toBe("30 Nov");
  expect(dateChipLabel("2025-01-01", "2026-12-11")).toBe("1 Jan 2025");
  expect(dateChipLabel("2026-12-31", "2027-01-01")).toBe("Yesterday");
});
