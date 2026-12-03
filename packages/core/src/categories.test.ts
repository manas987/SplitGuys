import { expect, test } from "bun:test";
import { CATEGORIES, isCategory } from "./categories";

test("general exists", () => {
  expect(isCategory("general")).toBe(true);
  expect(CATEGORIES.find((c) => c.id === "general")).toBeDefined();
});
test("ids unique", () => {
  expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(CATEGORIES.length);
});
test("unknown id rejected", () => {
  expect(isCategory("nope")).toBe(false);
  expect(isCategory("toString")).toBe(false);
});
