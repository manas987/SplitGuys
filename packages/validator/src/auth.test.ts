import { expect, test } from "bun:test";
import { AuthStart, DeleteAccount, UpdateMe, VerifyCode } from "./auth";

test("AuthStart lowercases email", () => {
  expect(AuthStart.parse({ email: "A@B.co" })).toEqual({ email: "a@b.co" });
  expect(AuthStart.safeParse({ email: "nope" }).success).toBe(false);
});
test("VerifyCode: 6-digit code, optional name (new accounts), client defaults to web", () => {
  expect(VerifyCode.parse({ email: "A@B.co", code: "012345" })).toEqual({ email: "a@b.co", code: "012345", client: "web" });
  expect(VerifyCode.parse({ email: "a@b.co", code: "012345", name: "Al", client: "mobile" }).name).toBe("Al");
  for (const code of ["12345", "1234567", "abcdef", " 12345"]) expect(VerifyCode.safeParse({ email: "a@b.co", code }).success).toBe(false);
  expect(VerifyCode.safeParse({ email: "a@b.co", code: "123456", name: "" }).success).toBe(false);
  expect(VerifyCode.safeParse({ email: "a@b.co", code: "123456", client: "tv" }).success).toBe(false);
});
test("UpdateMe: all optional, currency validated", () => {
  expect(UpdateMe.parse({})).toEqual({});
  expect(UpdateMe.parse({ defaultCurrency: "EUR" })).toEqual({ defaultCurrency: "EUR" });
  expect(UpdateMe.safeParse({ defaultCurrency: "ZZZ" }).success).toBe(false);
  expect(UpdateMe.safeParse({ name: "" }).success).toBe(false);
});
test("DeleteAccount needs an emailed code", () => {
  expect(DeleteAccount.parse({ code: "123456" })).toEqual({ code: "123456" });
  expect(DeleteAccount.safeParse({ code: "" }).success).toBe(false);
  expect(DeleteAccount.safeParse({}).success).toBe(false);
});
