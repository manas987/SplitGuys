import { expect, test } from "bun:test";
import { ApiError, NetworkError } from "@repo/api-client";
import { FORGOT_SENT, forgotEmail, forgotError } from "./forgot";

test("forgotEmail trims + lowercases a valid email, null otherwise", () => {
  expect(forgotEmail("  Alice@Example.com ")).toBe("alice@example.com");
  expect(forgotEmail("")).toBeNull();
  expect(forgotEmail("nope")).toBeNull();
});

test("confirmation never reveals whether the account exists", () => {
  expect(FORGOT_SENT).toBe("If an account exists for that email, we've sent a reset link. It expires in 1 hour. Open it on this phone or any device.");
});

test("forgotError: rate limit shows the wait, network/other errors are generic", () => {
  expect(forgotError(null)).toBeNull();
  expect(forgotError(new ApiError(429, "RATE_LIMITED", "Too many requests", undefined, 120))).toBe("Too many requests. Try again in 2 min.");
  expect(forgotError(new ApiError(429, "RATE_LIMITED", "Too many requests"))).toBe("Too many requests. Try again in a few minutes.");
  expect(forgotError(new NetworkError("x"))).toBe("Can't reach the server. Check your connection.");
});
