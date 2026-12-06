import { expect, test } from "bun:test";
import { DeleteAccount, ForgotPassword, Login, ResetPassword, Signup, UpdateMe } from "./auth";

test("Signup accepts valid input, lowercases email, defaults client", () => {
  expect(
    Signup.parse({ name: "Al", email: "A@B.co", password: "12345678" }),
  ).toEqual({
    name: "Al",
    email: "a@b.co",
    password: "12345678",
    client: "web",
  });
});
test("Signup rejects short/long password and bad client", () => {
  const base = { name: "Al", email: "a@b.co" };
  expect(Signup.safeParse({ ...base, password: "1234567" }).success).toBe(
    false,
  );
  expect(Signup.safeParse({ ...base, password: "x".repeat(129) }).success).toBe(
    false,
  );
  expect(
    Signup.safeParse({ ...base, password: "12345678", client: "tv" }).success,
  ).toBe(false);
});
test("Login requires a password", () => {
  expect(
    Login.parse({ email: "a@b.co", password: "x", client: "mobile" }).client,
  ).toBe("mobile");
  expect(Login.safeParse({ email: "a@b.co", password: "" }).success).toBe(
    false,
  );
});
test("UpdateMe: all optional, currency validated", () => {
  expect(UpdateMe.parse({})).toEqual({});
  expect(UpdateMe.parse({ defaultCurrency: "EUR" })).toEqual({
    defaultCurrency: "EUR",
  });
  expect(UpdateMe.safeParse({ defaultCurrency: "ZZZ" }).success).toBe(false);
  expect(UpdateMe.safeParse({ name: "" }).success).toBe(false);
});
test("ForgotPassword lowercases email; ResetPassword reuses signup password rules", () => {
  expect(ForgotPassword.parse({ email: "A@B.co" })).toEqual({ email: "a@b.co" });
  expect(ForgotPassword.safeParse({ email: "nope" }).success).toBe(false);
  expect(ResetPassword.parse({ token: "t", password: "12345678" })).toEqual({ token: "t", password: "12345678" });
  expect(ResetPassword.safeParse({ token: "t", password: "1234567" }).success).toBe(false);
  expect(ResetPassword.safeParse({ token: "t", password: "x".repeat(129) }).success).toBe(false);
  expect(ResetPassword.safeParse({ token: "", password: "12345678" }).success).toBe(false);
  expect(ResetPassword.safeParse({ token: "x".repeat(201), password: "12345678" }).success).toBe(false);
});
test("DeleteAccount needs the current password (any non-empty, like Login)", () => {
  expect(DeleteAccount.parse({ password: "x" })).toEqual({ password: "x" });
  expect(DeleteAccount.safeParse({ password: "" }).success).toBe(false);
  expect(DeleteAccount.safeParse({}).success).toBe(false);
  expect(DeleteAccount.safeParse({ password: "x".repeat(129) }).success).toBe(false);
});
