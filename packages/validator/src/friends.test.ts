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

test("AddFriend by userId (someone from a shared group; their email is never shown)", () => {
  const id = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  expect(AddFriend.parse({ userId: id })).toEqual({ userId: id });
  expect(AddFriend.safeParse({ userId: "nope" }).success).toBe(false);
});
