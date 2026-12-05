import { afterEach, beforeEach, expect, setSystemTime, test } from "bun:test";
import { loginFailureCount, recordFailure, resetLoginFailures } from "./handlers";

beforeEach(() => resetLoginFailures());
afterEach(() => {
  setSystemTime();
  resetLoginFailures();
});

test("expired failure entries are swept, so attacker-chosen emails can't grow the map forever", () => {
  setSystemTime(new Date("2026-12-01T00:00:00Z"));
  for (let i = 0; i <= 10_000; i++) recordFailure(`u${i}@example.com`, "local");
  expect(loginFailureCount()).toBe(20_002);
  setSystemTime(new Date("2026-12-01T01:01:00Z")); // past both windows (15 min, 1 h)
  recordFailure("new@example.com", "local");
  expect(loginFailureCount()).toBe(2);
});
