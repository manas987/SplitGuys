import { expect, test } from "bun:test";
import { ApiError, NetworkError } from "@repo/api-client";
import { deleteAccountError } from "./deleteAccount";

test("wrong password is an inline field error, not a sign-out", () => {
  expect(deleteAccountError(new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password"))).toEqual({ password: "That password isn't right." });
  expect(deleteAccountError(new ApiError(400, "VALIDATION_ERROR", "Invalid input"))).toEqual({ password: "Enter your password." });
});

test("unsettled balances point the user to settle up first", () => {
  expect(deleteAccountError(new ApiError(409, "BALANCES_NOT_SETTLED", "x"))).toEqual({ unsettled: "Settle up with everyone before deleting your account." });
});

test("rate limit shows the wait; other errors are generic", () => {
  expect(deleteAccountError(new ApiError(429, "RATE_LIMITED", "Too many requests", undefined, 30))).toEqual({ form: "Too many attempts. Try again in 30 s." });
  expect(deleteAccountError(new NetworkError("x"))).toEqual({ form: "Can't reach the server. Check your connection." });
  expect(deleteAccountError(null)).toEqual({});
});
