import { expect, test } from "bun:test";
import { AddFriend } from "./friends";

test("AddFriend", () => {
  expect(AddFriend.parse({ email: "X@Y.io" })).toEqual({ email: "x@y.io" });
  expect(AddFriend.parse({ email: "x@y.io", name: " Xi " })).toEqual({
    email: "x@y.io",
    name: "Xi",
  });
  expect(AddFriend.safeParse({ email: "bad" }).success).toBe(false);
  expect(AddFriend.safeParse({ email: "x@y.io", name: "" }).success).toBe(
    false,
  );
});
