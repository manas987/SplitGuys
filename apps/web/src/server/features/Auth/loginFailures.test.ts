import { afterEach, expect, setSystemTime, test } from "bun:test";
import { loginFailureCount, recordFailure, resetLoginFailures } from "./handlers";

afterEach(() => {
  setSystemTime();
  resetLoginFailures();
});

test("expired failure entries are swept, so attacker-chosen emails can't grow the map forever", () => {
  setSystemTime(new Date("2026-12-01T00:00:00Z"));
  for (let i = 0; i <= 10_000; i++) recordFailure(`u${i}@example.com`);
  expect(loginFailureCount()).toBe(10_001);
  setSystemTime(new Date("2026-12-01T00:16:00Z")); // past the 15-min window
  recordFailure("new@example.com");
  expect(loginFailureCount()).toBe(1);
});
