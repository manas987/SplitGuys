import { expect, test } from "bun:test";
import { dayLabel, groupByDay, monthGrid, relativeTime, retryText, shortDate } from "./dates";

const now = new Date(2026, 11, 11, 16, 0, 0);

test("shortDate is day + short month, year only when not this year", () => {
  expect(shortDate("2026-12-11", now)).toBe("11 Dec");
  expect(shortDate("2025-01-03", now)).toBe("3 Jan 2025");
  expect(shortDate("2026-12-11T10:00:00.000Z", now)).toBe("11 Dec");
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

test("dayLabel and groupByDay bucket by local calendar day", () => {
  expect(dayLabel(new Date(2026, 11, 11, 1).toISOString(), now)).toBe("Today");
  expect(dayLabel(new Date(2026, 11, 10, 23).toISOString(), now)).toBe("Yesterday");
  expect(dayLabel(new Date(2026, 11, 2, 23).toISOString(), now)).toBe("2 Dec");
  const rows = [new Date(2026, 11, 11, 9), new Date(2026, 11, 11, 8), new Date(2026, 11, 9, 8)].map((d) => ({ createdAt: d.toISOString() }));
  expect(groupByDay(rows, now).map((s) => [s.title, s.data.length])).toEqual([["Today", 2], ["9 Dec", 1]]);
});

test("monthGrid pads to Monday-first weeks", () => {
  const g = monthGrid(2026, 11); // Dec 2026 starts on a Tuesday
  expect(g[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
  expect(g.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
  expect(g.every((w) => w.length === 7)).toBe(true);
});

test("retryText rounds the lockout up to whole minutes, seconds under a minute", () => {
  expect(retryText(840)).toBe("Try again in 14 min");
  expect(retryText(61)).toBe("Try again in 2 min");
  expect(retryText(30)).toBe("Try again in 30 s");
  expect(retryText(undefined)).toBe("Try again in a few minutes");
});
