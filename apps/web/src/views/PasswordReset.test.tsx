import { expect, test } from "bun:test";
import { ApiError } from "@repo/api-client";
import { renderToStaticMarkup as html } from "react-dom/server";
import { ForgotSent, forgotMessage } from "./ForgotPasswordView";
import { ResetDone, ResetInvalid, resetMessage, resetProblems } from "./ResetPasswordView";

const apiErr = (status: number, code: string, retryAfterSec?: number) => new ApiError(status, code, code, undefined, retryAfterSec);

test("forgot: confirmation never reveals whether the account exists", () => {
  const out = html(<ForgotSent />);
  expect(out).toContain("If an account exists for that email, we&#x27;ve sent a reset link. It expires in 1 hour.");
  expect(out).toContain('href="/login"');
});

test("forgot: rate limit is friendly and uses Retry-After", () => {
  expect(forgotMessage(apiErr(429, "RATE_LIMITED", 120))).toBe("Too many reset requests. Try again in 2 minutes.");
  expect(forgotMessage(apiErr(429, "RATE_LIMITED"))).toContain("Too many reset requests");
  expect(forgotMessage(apiErr(400, "VALIDATION_ERROR"))).toBe("Enter a valid email address.");
  expect(forgotMessage(new Error("x"))).toBe("Couldn't reach the server. Try again.");
});

test("reset: password rules come from the shared schema; confirm must match", () => {
  expect(resetProblems({ password: "", confirm: "" }).password).toBe("Enter a new password.");
  expect(resetProblems({ password: "short", confirm: "short" }).password).toBe("Use at least 8 characters.");
  expect(resetProblems({ password: "x".repeat(129), confirm: "x".repeat(129) }).password).toBe("Use 128 characters or fewer.");
  expect(resetProblems({ password: "longenough", confirm: "different" })).toEqual({ confirm: "Passwords don't match." });
  expect(resetProblems({ password: "longenough", confirm: "longenough" })).toEqual({});
});

test("reset: error mapping", () => {
  expect(resetMessage(apiErr(400, "INVALID_RESET_TOKEN"))).toBe("invalid");
  expect(resetMessage(apiErr(429, "RATE_LIMITED", 30))).toBe("Too many attempts. Try again in 30 seconds.");
  expect(resetMessage(apiErr(400, "VALIDATION_ERROR"))).toBe("Use 8 to 128 characters.");
});

test("reset: invalid link offers a new one; success offers login", () => {
  const bad = html(<ResetInvalid />);
  expect(bad).toContain("This link is invalid or has expired");
  expect(bad).toContain('href="/forgot-password"');
  const ok = html(<ResetDone />);
  expect(ok).toContain('href="/login"');
  expect(ok).toContain("Log in");
});
