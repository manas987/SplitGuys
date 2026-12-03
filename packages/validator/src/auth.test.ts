import { expect, test } from "bun:test";
import { Login, Signup, UpdateMe } from "./auth";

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
