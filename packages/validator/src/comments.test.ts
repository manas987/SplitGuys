import { expect, test } from "bun:test";
import { CreateComment } from "./comments";

test("CreateComment trims and bounds content", () => {
  expect(CreateComment.parse({ content: " hi " })).toEqual({ content: "hi" });
  expect(CreateComment.safeParse({ content: "  " }).success).toBe(false);
  expect(CreateComment.safeParse({ content: "x".repeat(1001) }).success).toBe(
    false,
  );
});
