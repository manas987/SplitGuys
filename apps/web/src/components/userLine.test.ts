import { expect, test } from "bun:test";
import { statusLine } from "./userLine";

test("statusLine: only invited people get a note; no emails", () => {
  expect(statusLine({ status: "active" })).toBe("");
  expect(statusLine({ status: "invited" })).toBe("Invited");
  expect(statusLine({ status: "deleted" })).toBe("");
});
