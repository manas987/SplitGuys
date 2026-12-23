import { expect, test } from "bun:test";
import { dayLabel, groupByDay, longDate, monthGrid, monthLabel, relativeTime, shortDate, todayIso, waitText } from "./dates";

const now = new Date(2026, 11, 11, 16, 0, 0);

test("shortDate is day + short month, year only when not this year", () => {
  expect(shortDate("2026-12-11", now)).toBe("11 Dec");
  expect(shortDate("2025-01-03", now)).toBe("3 Jan 2025");
  expect(shortDate(new Date(2026, 11, 11, 10).toISOString(), now)).toBe("11 Dec");
});

test("longDate always has the year: 19 Dec 2026; date-only strings never shift a day", () => {
  expect(longDate("2026-12-19")).toBe("19 Dec 2026");
  expect(longDate("2026-01-01")).toBe("1 Jan 2026");
  expect(longDate(new Date(2026, 11, 19, 23, 30).toISOString())).toBe("19 Dec 2026");
});

test("monthLabel: YYYY-MM(-DD) → December 2026", () => {
  expect(monthLabel("2026-12-01")).toBe("December 2026");
  expect(monthLabel("2026-01")).toBe("January 2026");
});

test("relativeTime: just now, minutes, hours, yesterday, days, then a date", () => {
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  expect(relativeTime(ago(20_000), now)).toBe("just now");
  expect(relativeTime(ago(5 * 60_000), now)).toBe("5m ago");
  expect(relativeTime(ago(2 * 3_600_000), now)).toBe("2h ago");
  expect(relativeTime(new Date(2026, 11, 10, 9).toISOString(), now)).toBe("Yesterday");
  expect(relativeTime(new Date(2026, 11, 7, 9).toISOString(), now)).toBe("4d ago");
  expect(relativeTime(new Date(2026, 10, 1, 9).toISOString(), now)).toBe("1 Nov");
});

test("dayLabel and groupByDay bucket by local calendar day; a date-only string is that day everywhere", () => {
  expect(dayLabel(new Date(2026, 11, 11, 1).toISOString(), now)).toBe("Today");
  expect(dayLabel(new Date(2026, 11, 10, 23).toISOString(), now)).toBe("Yesterday");
  expect(dayLabel(new Date(2026, 11, 2, 23).toISOString(), now)).toBe("2 Dec");
  expect(dayLabel("2026-12-11", now)).toBe("Today");
  expect(dayLabel("2026-12-08", now)).toBe("8 Dec");
  const rows = [new Date(2026, 11, 11, 9), new Date(2026, 11, 11, 8), new Date(2026, 11, 9, 8)].map((d) => ({ createdAt: d.toISOString() }));
  expect(groupByDay(rows, now).map((s) => [s.title, s.data.length])).toEqual([["Today", 2], ["9 Dec", 1]]);
});

test("monthGrid pads to Monday-first weeks", () => {
  const g = monthGrid(2026, 11); // Dec 2026 starts on a Tuesday
  expect(g[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
  expect(g.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
  expect(g.every((w) => w.length === 7)).toBe(true);
});

test("todayIso is the local calendar date", () => {
  expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});

test("audit: unparseable dates render as empty text, not NaN", () => {
  expect(shortDate("garbage", now)).toBe("");
  expect(longDate("garbage")).toBe("");
  expect(relativeTime("garbage", now)).toBe("");
});

test("hunt #51: wait times read naturally", () => {
  expect(waitText(1)).toBe("in 1 second");
  expect(waitText(45)).toBe("in 45 seconds");
  expect(waitText(60)).toBe("in 1 minute");
  expect(waitText(61)).toBe("in 2 minutes");
  expect(waitText(86_400)).toBe("in 24 hours");
  expect(waitText(5400)).toBe("in 2 hours");
  expect(waitText(undefined)).toBe("in a little while");
});
