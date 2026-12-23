import { expect, test } from "bun:test";
import { retryText } from "./dates";

// Display dates are tested in packages/core (dates.test.ts).

test("retryText rounds the lockout up to whole minutes, seconds under a minute", () => {
  expect(retryText(840)).toBe("Try again in 14 minutes");
  expect(retryText(61)).toBe("Try again in 2 minutes");
  expect(retryText(30)).toBe("Try again in 30 seconds");
  expect(retryText(undefined)).toBe("Try again in a few minutes");
});
