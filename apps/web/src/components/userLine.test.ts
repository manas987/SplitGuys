import { expect, test } from "bun:test";
import { emailLine } from "./userLine";

test("deleted users never show their placeholder email; invited are marked", () => {
  expect(emailLine({ email: "a@x.com", status: "active" })).toBe("a@x.com");
  expect(emailLine({ email: "b@x.com", status: "invited" })).toBe("b@x.com · invited");
  expect(emailLine({ email: "deleted+123@invalid", status: "deleted" })).toBe("");
});
